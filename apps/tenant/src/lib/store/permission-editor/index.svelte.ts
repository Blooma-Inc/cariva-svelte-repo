import { hashKey, type QueryClient, type QueryKey } from '@tanstack/svelte-query';
import { permissionEditorQueries } from '$lib/hooks/permissions/permission-editor-queries';
import { SvelteMap } from 'svelte/reactivity';
import { isAxiosError } from 'axios';
import type { RootStore } from '../index.svelte';
import {
	canEditPermissions,
	permissionChanges,
	accessRows,
	type PermissionEditorData,
	type PermissionEditorForm
} from '$lib/utils/permission-editor';
import { PERMISSIONS } from '$lib/configs/permissions';
import { permissions } from '$lib/hooks/permissions/fetch-key-factory';
import { role } from '$lib/hooks/roles/fetch-key-factory';
import server from '$lib/requests';
import { parseError } from '$lib/utils/errorHandler';

export default class PermissionEditorStore {
	data = $state<PermissionEditorData | null>(null);
	loading = $state(false);
	saving = $state(false);
	error = $state('');
	saveError = $state('');
	private disposed = false;
	private controller = new AbortController();
	private catalog: PermissionItem[] = [];
	constructor(
		private root: RootStore,
		private session: string,
		readonly userUid: string,
		private client: QueryClient
	) {}
	get queries() {
		return permissionEditorQueries(
			this.session,
			this.userUid,
			() => this.session === this.root.AuthStore.sessionKey && canEditPermissions(this.root)
		);
	}
	isReadQuery(queryKey: QueryKey) {
		return Object.values(this.queries).some(
			(query) => hashKey(query.queryKey) === hashKey(queryKey)
		);
	}
	initialize(
		person: UserProfileItem,
		catalog: PermissionItem[],
		access: UserAccessSummary,
		roles: RoleItem[]
	) {
		this.catalog = catalog;
		try {
			return this.accept(access, person, roles);
		} catch (error) {
			this.error = parseError(error);
			return null;
		}
	}
	private async cancelAccessReads() {
		await Promise.all(
			[this.queries.access, this.queries.person].map((query) =>
				this.client.cancelQueries({ queryKey: query.queryKey, exact: true })
			)
		);
		this.check();
	}

	private cacheAccess(access: UserAccessSummary) {
		this.client.setQueryData<CarivaServerResp<UserAccessSummary>>(
			this.queries.access.queryKey,
			(previous) => (previous ? { ...previous, data: access } : undefined)
		);
		this.client.setQueryData<CarivaServerResp<UserProfileItem>>(
			this.queries.person.queryKey,
			(previous) =>
				previous ? { ...previous, data: { ...previous.data, role: access.role } } : undefined
		);
	}

	get allowed() {
		return (
			!this.disposed &&
			this.session === this.root.AuthStore.sessionKey &&
			canEditPermissions(this.root)
		);
	}
	private check() {
		if (!this.allowed) throw new Error('Permission editor access changed.');
	}
	dispose() {
		this.disposed = true;
		this.controller.abort();
		this.data = null;
	}
	private accept(access: UserAccessSummary, person: UserProfileItem, roleCatalog: RoleItem[]) {
		this.check();
		if (
			access.user_uid !== this.userUid ||
			person.uid !== this.userUid ||
			access.revision.length !== 64 ||
			access.overrides.some((item) => item.user_uid !== this.userUid) ||
			(access.role !== null && access.role.scope !== 'tenant')
		)
			throw new Error('Staff permission scope changed.');
		this.data = {
			staff: { ...person, role: access.role },
			access,
			roleCatalog,
			rows: accessRows(
				this.catalog,
				access,
				this.root.PermissionStore.can(PERMISSIONS.BRANCHES_MANAGE)
			),
			unlistedOverrides: access.overrides.filter(
				(item) => !this.catalog.some((permission) => permission.uid === item.permission_uid)
			).length
		};
		return this.data;
	}
	async load() {
		this.loading = true;
		this.error = '';
		try {
			this.check();
			if (!this.userUid) throw new Error('Select a staff member.');
			const queries = this.queries;
			await Promise.all(
				Object.values(queries).map((query) =>
					this.client.invalidateQueries({
						queryKey: query.queryKey,
						exact: true,
						refetchType: 'none'
					})
				)
			);
			const [person, catalog, access, roles] = await Promise.all([
				this.client.fetchQuery(queries.person),
				this.client.fetchQuery(queries.catalog),
				this.client.fetchQuery(queries.access),
				this.client.fetchQuery(queries.roles)
			]);
			this.check();
			this.catalog = catalog.data;
			return this.accept(access.data, person.data, roles.data);
		} catch (error) {
			if (!this.disposed) this.error = parseError(error);
			return null;
		} finally {
			this.loading = false;
		}
	}
	private async recover(error: unknown) {
		if (!this.allowed) return null;
		const adminExists =
			isAxiosError<{ code?: string }>(error) &&
			error.response?.status === 409 &&
			error.response.data?.code === 'TENANT_ADMIN_ALREADY_EXISTS';
		const conflict = isAxiosError(error) && error.response?.status === 409;
		this.saveError = adminExists
			? parseError(error)
			: conflict
				? 'Access changed since you opened this editor. No submitted changes were applied. Review your draft against the refreshed access before saving again.'
				: `Could not confirm the save. ${parseError(error)} Review the refreshed access before trying again.`;
		const latest = await this.load();
		if (!latest) {
			this.data = null;
			this.saveError = `${adminExists ? `${this.saveError} ` : ''}Unable to confirm the latest access. Reload before editing again.`;
		}
		return latest;
	}
	async save(draft: PermissionEditorForm['rows']) {
		if (this.saving || !this.data) return null;
		const changes = permissionChanges(this.data.rows, draft);
		if (!changes.length) return null;
		if (changes.length > 500) {
			this.saveError = 'Save at most 500 permission changes at a time.';
			return null;
		}
		const intended = new SvelteMap(changes.map((item) => [item.row.uid, item.choice]));
		const snapshot = this.data;
		this.saving = true;
		this.saveError = '';
		try {
			this.check();
			await this.cancelAccessReads();
			const result = await server.patch<CarivaServerResp<UserAccessSummary>>(
				permissions.patchOverrides(this.userUid),
				{
					revision: snapshot.access.revision,
					changes: changes.map((item) => ({
						permission_uid: item.row.uid,
						action: item.choice === 'default' ? 'reset' : item.choice === 'block' ? 'deny' : 'allow'
					}))
				},
				{ signal: this.controller.signal }
			);
			const latest = this.accept(result.data.data, snapshot.staff, snapshot.roleCatalog);
			this.cacheAccess(result.data.data);
			return {
				data: latest,
				success: true,
				draft: latest.rows.map((row) => ({ uid: row.uid, choice: row.choice }))
			};
		} catch (error) {
			const latest = await this.recover(error);
			return latest
				? {
						data: latest,
						success: false,
						draft: latest.rows.map((row) => ({
							uid: row.uid,
							choice: intended.get(row.uid) ?? row.choice
						}))
					}
				: null;
		} finally {
			this.saving = false;
		}
	}
	async saveRole(roleUid: string | null, confirmEmpty: boolean) {
		if (this.saving || !this.data) return false;
		const snapshot = this.data;
		this.saving = true;
		this.saveError = '';
		try {
			this.check();
			if (
				(roleUid === null && !confirmEmpty) ||
				(roleUid !== null &&
					!snapshot.roleCatalog.some(
						(item) =>
							item.uid === roleUid && item.scope === 'tenant' && item.is_system && item.is_enabled
					))
			)
				throw new Error('Choose one valid tenant role, or confirm removal of the assigned role.');
			await this.cancelAccessReads();
			const result = await server.put<CarivaServerResp<UserAccessSummary>>(
				role.assignStaff(this.userUid),
				{ revision: snapshot.access.revision, role_uid: roleUid },
				{ signal: this.controller.signal }
			);
			if ((result.data.data.role?.uid ?? null) !== roleUid)
				throw new Error(
					'The server returned a different role assignment. Review the refreshed access before trying again.'
				);
			this.accept(result.data.data, snapshot.staff, snapshot.roleCatalog);
			this.cacheAccess(result.data.data);
			return true;
		} catch (error) {
			await this.recover(error);
			return false;
		} finally {
			this.saving = false;
		}
	}
}
