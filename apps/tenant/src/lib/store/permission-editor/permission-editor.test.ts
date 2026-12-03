import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), patch: vi.fn(), put: vi.fn() } }));
import server from '$lib/requests';
import type { RootStore } from '../index.svelte';
import PermissionEditorStore from './index.svelte';
const permission = {
	uid: 'p',
	name: 'View patients',
	code: 'patients.read',
	module: 'patients',
	description: '',
	is_enabled: true
} as PermissionItem;
const role = {
	uid: 'role-a',
	name: 'Receptionist',
	scope: 'tenant',
	is_system: true,
	is_enabled: true
} as RoleItem;
let revision: string;
let overrides: UserPermissionOverrideItem[];
let catalog: PermissionItem[];
let assignedRole: RoleItem | null;
let permitted: boolean;
let manageBranches: boolean;
let session: string;
let client: QueryClient;
function summary(): UserAccessSummary {
	return {
		user_uid: 'person',
		revision,
		role: assignedRole,
		overrides,
		permissions: catalog.map((item) => ({
			permission: item,
			is_granted:
				overrides.find((o) => o.permission_uid === item.uid)?.is_granted ?? !!assignedRole,
			role_uid: assignedRole?.uid ?? null,
			override_uid: overrides.find((o) => o.permission_uid === item.uid)?.uid ?? null,
			source: overrides.some((o) => o.permission_uid === item.uid) ? 'override_deny' : 'role'
		})),
		effective_permissions: catalog
			.filter(
				(item) => overrides.find((o) => o.permission_uid === item.uid)?.is_granted ?? !!assignedRole
			)
			.map((item) => item.code),
		branch_uids: []
	};
}
function setup() {
	return new PermissionEditorStore(
		{
			AuthStore: {
				get sessionKey() {
					return session;
				}
			},
			PermissionStore: { canAll: () => permitted, can: () => manageBranches }
		} as unknown as RootStore,
		session,
		'person',
		client
	);
}
beforeEach(() => {
	vi.resetAllMocks();
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	revision = 'a'.repeat(64);
	overrides = [];
	catalog = [permission];
	assignedRole = role;
	permitted = true;
	manageBranches = false;
	session = 'actor-tenant';
	vi.mocked(server.get).mockImplementation(async (path) => {
		let data: unknown;
		if (path === '/staff/person')
			data = { uid: 'person', role: assignedRole, branch_assignments: [] };
		else if (path === '/permissions/catalog') data = catalog;
		else if (path === '/permissions/users/person/access') data = summary();
		else if (path === '/role') data = [role, { ...role, uid: 'role-b' }];
		else throw new Error(`Unexpected endpoint ${path}`);
		return { data: { data } };
	});
});
it('loads authoritative defaults and provenance without per-role requests', async () => {
	const editor = setup();
	await editor.load();
	expect(editor.data?.access.role?.uid).toBe(role.uid);
	expect(editor.data?.rows[0].roleDefault).toBe(true);
	expect(editor.data?.rows[0].savedAccess).toBe(true);
	expect(server.get).toHaveBeenCalledTimes(4);
});
it('uses one revision-protected atomic patch for allow, block and reset', async () => {
	catalog = [permission, { ...permission, uid: 'q' }, { ...permission, uid: 'r' }];
	overrides = [
		{
			uid: 'old',
			user_uid: 'person',
			permission_uid: 'r',
			is_granted: true
		} as UserPermissionOverrideItem
	];
	const editor = setup();
	await editor.load();
	vi.mocked(server.patch).mockImplementation(async () => {
		revision = 'b'.repeat(64);
		overrides = [
			{ uid: 'p-o', user_uid: 'person', permission_uid: 'p', is_granted: true },
			{ uid: 'q-o', user_uid: 'person', permission_uid: 'q', is_granted: false }
		] as UserPermissionOverrideItem[];
		return { data: { data: summary() } };
	});
	const result = await editor.save([
		{ uid: 'p', choice: 'allow' },
		{ uid: 'q', choice: 'block' },
		{ uid: 'r', choice: 'default' }
	]);
	expect(server.patch).toHaveBeenCalledExactlyOnceWith(
		'/permissions/users/person/overrides',
		{
			revision: 'a'.repeat(64),
			changes: [
				{ permission_uid: 'p', action: 'allow' },
				{ permission_uid: 'q', action: 'deny' },
				{ permission_uid: 'r', action: 'reset' }
			]
		},
		expect.anything()
	);
	expect(result?.success).toBe(true);
	expect(editor.data?.access.revision).toBe('b'.repeat(64));
});
it('refreshes on 409 and retains only the intended draft without retrying the write', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.patch).mockImplementation(async () => {
		revision = 'b'.repeat(64);
		throw new AxiosError('Conflict', '409', undefined, undefined, { status: 409 } as never);
	});
	const result = await editor.save([{ uid: 'p', choice: 'block' }]);
	expect(result?.success).toBe(false);
	expect(result?.draft[0].choice).toBe('block');
	expect(editor.data?.rows[0].choice).toBe('default');
	expect(editor.saveError).toContain('No submitted changes were applied');
	expect(server.patch).toHaveBeenCalledTimes(1);
});
it('honors the branch-management permission for protected edits', async () => {
	catalog = [{ ...permission, code: 'branches.manage' }];
	const editor = setup();
	await editor.load();
	expect(editor.data?.rows[0].is_enabled).toBe(false);
	await editor.save([{ uid: 'p', choice: 'block' }]);
	expect(server.patch).not.toHaveBeenCalled();
});
it('checks permissions and rejects a summary for another staff member', async () => {
	const editor = setup();
	permitted = false;
	await editor.load();
	expect(server.get).not.toHaveBeenCalled();
	permitted = true;
	vi.mocked(server.get).mockResolvedValue({ data: { data: { ...summary(), user_uid: 'other' } } });
	await editor.load();
	expect(editor.data).toBeNull();
});
it('does not populate state from a late response after a session change', async () => {
	const editor = setup();
	vi.mocked(server.get).mockImplementation(async () => {
		session = 'another-actor';
		return { data: { data: {} } };
	});
	await editor.load();
	expect(editor.data).toBeNull();
	expect(editor.error).toContain('access changed');
});
it('replaces the role against the revision and preserves explicit overrides in returned state', async () => {
	overrides = [
		{
			uid: 'old',
			user_uid: 'person',
			permission_uid: 'p',
			is_granted: false
		} as UserPermissionOverrideItem
	];
	const editor = setup();
	await editor.load();
	vi.mocked(server.put).mockImplementation(async () => {
		assignedRole = { ...role, uid: 'role-b' };
		revision = 'b'.repeat(64);
		return { data: { data: summary() } };
	});
	expect(await editor.saveRole('role-b', false)).toBe(true);
	expect(server.put).toHaveBeenCalledWith(
		'/staff/person/role',
		{ revision: 'a'.repeat(64), role_uid: 'role-b' },
		expect.anything()
	);
	expect(editor.data?.rows[0].choice).toBe('block');
	expect(editor.data?.access.role?.uid).toBe('role-b');
});
it('requires explicit confirmation before removing the assigned role', async () => {
	overrides = [
		{
			uid: 'kept',
			user_uid: 'person',
			permission_uid: 'p',
			is_granted: true
		} as UserPermissionOverrideItem
	];
	const editor = setup();
	await editor.load();
	expect(await editor.saveRole(null, false)).toBe(false);
	expect(server.put).not.toHaveBeenCalled();
	vi.mocked(server.put).mockImplementation(async () => {
		assignedRole = null;
		return { data: { data: summary() } };
	});
	expect(await editor.saveRole(null, true)).toBe(true);
	expect(editor.data?.access.role).toBeNull();
	expect(server.put).toHaveBeenLastCalledWith(
		'/staff/person/role',
		{ revision: 'a'.repeat(64), role_uid: null },
		expect.anything()
	);
	await editor.load();
	expect(editor.data?.access.role).toBeNull();
	expect(editor.data?.access.overrides[0].uid).toBe('kept');
	expect(editor.data?.rows[0].roleDefault).toBe(false);
	expect(editor.data?.rows[0].savedAccess).toBe(true);
});
it('refreshes a role conflict without replaying the replacement', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.put).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, { status: 409 } as never)
	);
	expect(await editor.saveRole('role-b', false)).toBe(false);
	expect(server.put).toHaveBeenCalledTimes(1);
	expect(editor.saveError).toContain('Access changed');
});

it('rejects a successful write response scoped to another staff member', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.patch).mockResolvedValue({
		data: { data: { ...summary(), user_uid: 'other' } }
	});
	const result = await editor.save([{ uid: 'p', choice: 'block' }]);
	expect(result?.success).toBe(false);
	expect(editor.data?.access.user_uid).toBe('person');
	expect(editor.data?.rows[0].choice).toBe('default');
});

it('refuses a role outside the assignable catalog', async () => {
	const editor = setup();
	await editor.load();
	expect(await editor.saveRole('unknown-role', false)).toBe(false);
	expect(server.put).not.toHaveBeenCalled();
});
it('does not report success if a role removal returns the old role', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.put).mockResolvedValue({ data: { data: summary() } });
	expect(await editor.saveRole(null, true)).toBe(false);
	expect(editor.saveError).toContain('different role assignment');
});

afterEach(() => client.clear());

async function openCachedEditor() {
	const editor = setup();
	const queries = editor.queries;
	const observers = [
		new QueryObserver(client, queries.person),
		new QueryObserver(client, queries.catalog),
		new QueryObserver(client, queries.access),
		new QueryObserver(client, queries.roles)
	];
	const unsubscribe = observers.map((observer) => observer.subscribe(() => {}));
	const [person, catalog, access, roles] = await Promise.all([
		client.fetchQuery(queries.person),
		client.fetchQuery(queries.catalog),
		client.fetchQuery(queries.access),
		client.fetchQuery(queries.roles)
	]);
	editor.initialize(person.data, catalog.data, access.data, roles.data);
	return {
		editor,
		close: () => {
			unsubscribe.forEach((stop) => stop());
			editor.dispose();
		}
	};
}
it('reuses the four cached reads across five modal open and close cycles', async () => {
	for (let count = 0; count < 5; count++) {
		const modal = await openCachedEditor();
		expect(modal.editor.data?.access.role?.uid).toBe('role-a');
		modal.close();
	}
	expect(server.get).toHaveBeenCalledTimes(4);
});
it('keeps a saved role removal and explicit overrides cached on reopening', async () => {
	overrides = [
		{
			uid: 'kept',
			user_uid: 'person',
			permission_uid: 'p',
			is_granted: true
		} as UserPermissionOverrideItem
	];
	const modal = await openCachedEditor();
	vi.mocked(server.put).mockImplementation(async () => {
		assignedRole = null;
		revision = 'b'.repeat(64);
		return { data: { data: summary() } };
	});
	expect(await modal.editor.saveRole(null, true)).toBe(true);
	modal.close();
	const reopened = await openCachedEditor();
	expect(reopened.editor.data?.access.role).toBeNull();
	expect(reopened.editor.data?.staff.role).toBeNull();
	expect(reopened.editor.data?.rows[0].savedAccess).toBe(true);
	expect(reopened.editor.data?.access.revision).toBe('b'.repeat(64));
	expect(server.get).toHaveBeenCalledTimes(4);
	reopened.close();
});
it('keeps saved permission overrides cached on reopening', async () => {
	const modal = await openCachedEditor();
	vi.mocked(server.patch).mockImplementation(async () => {
		overrides = [
			{
				uid: 'saved',
				user_uid: 'person',
				permission_uid: 'p',
				is_granted: false
			} as UserPermissionOverrideItem
		];
		revision = 'b'.repeat(64);
		return { data: { data: summary() } };
	});
	expect((await modal.editor.save([{ uid: 'p', choice: 'block' }]))?.success).toBe(true);
	modal.close();
	const reopened = await openCachedEditor();
	expect(reopened.editor.data?.rows[0].choice).toBe('block');
	expect(reopened.editor.data?.rows[0].savedAccess).toBe(false);
	expect(server.get).toHaveBeenCalledTimes(4);
	reopened.close();
});
it('does not reuse another login session cached data', async () => {
	const first = await openCachedEditor();
	first.close();
	session = 'different-session';
	const second = await openCachedEditor();
	expect(server.get).toHaveBeenCalledTimes(8);
	second.close();
});
it('fetches again when the cached access has expired', async () => {
	const first = await openCachedEditor();
	const queries = first.editor.queries;
	first.close();
	client.setQueryData<CarivaServerResp<UserAccessSummary>>(
		queries.access.queryKey,
		(previous) => previous,
		{
			updatedAt: Date.now() - 6 * 60 * 1000
		}
	);
	const reopened = await openCachedEditor();
	expect(server.get).toHaveBeenCalledTimes(5);
	reopened.close();
});

it('shows the active tenant admin rejection and retains the saved role without replaying', async () => {
	const editor = setup();
	await editor.load();
	const savedRole = editor.data?.access.role;
	const message = 'An active tenant admin already exists for this tenant.';
	vi.mocked(server.put).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, {
			status: 409,
			data: { code: 'TENANT_ADMIN_ALREADY_EXISTS', message }
		} as never)
	);
	expect(await editor.saveRole('role-b', false)).toBe(false);
	expect(server.put).toHaveBeenCalledTimes(1);
	expect(editor.saveError).toBe(message);
	expect(editor.data?.access.role).toEqual(savedRole);
	expect(editor.saving).toBe(false);
});

it('keeps the tenant admin rejection visible when refreshing saved access fails', async () => {
	const editor = setup();
	await editor.load();
	const message = 'An active tenant admin already exists for this tenant.';
	vi.mocked(server.put).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, {
			status: 409,
			data: { code: 'TENANT_ADMIN_ALREADY_EXISTS', message }
		} as never)
	);
	vi.mocked(server.get).mockRejectedValue(new Error('Network unavailable'));
	expect(await editor.saveRole('role-b', false)).toBe(false);
	expect(editor.saveError).toContain(message);
	expect(editor.saveError).toContain('Reload before editing again');
	expect(editor.data).toBeNull();
	expect(editor.saving).toBe(false);
});
