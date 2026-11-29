import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { encounters } from './fetch-key-factory';
import { canReadEncounters, encounterViewer } from '$lib/utils/encounter-workspace';
import { PERMISSIONS } from '$lib/configs/permissions';
export function useEncounterRead<T>(
	branch: () => string,
	kind: Parameters<typeof encounters.workspace>[2],
	params: () => object = () => ({}),
	uid: () => string = () => '',
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const tenant = stores.AppStore.currentTenant.uid ?? '';
		const branchUid = branch();
		const viewer = encounterViewer(stores);
		const id = uid();
		const meta = encounters.workspace(tenant, branchUid, kind, params(), id);
		const allowed = () =>
			enabled() &&
			tenant === stores.AppStore.currentTenant.uid &&
			branchUid === branch() &&
			viewer === encounterViewer(stores) &&
			canReadEncounters(stores, branchUid) &&
			(kind !== 'practitioners' || stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_UPDATE)) &&
			(!['detail', 'history', 'practitioner-history'].includes(kind) || !!id);
		return {
			queryKey: [...meta.keys(), viewer],
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your encounter access or branch session changed.');
				const response = (
					await server.get<CarivaServerResp<T, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				const rows = Array.isArray(response.data) ? response.data : [response.data];
				if (
					!allowed() ||
					rows.some((row) => {
						if (!row || typeof row !== 'object') return true;
						const item = row as {
							tenant_uid?: string;
							branch_uid?: string;
							uid?: string;
							encounter_uid?: string;
						};
						return (
							(!['context', 'practitioners'].includes(kind) &&
								(item.tenant_uid !== tenant || item.branch_uid !== branchUid)) ||
							(item.tenant_uid !== undefined && item.tenant_uid !== tenant) ||
							(item.branch_uid !== undefined && item.branch_uid !== branchUid) ||
							(kind === 'context' && item.uid !== branchUid) ||
							(kind === 'detail' && item.uid !== id) ||
							((kind === 'history' || kind === 'practitioner-history') && item.encounter_uid !== id)
						);
					})
				)
					throw new Error('Encounter data does not match this branch session.');
				return { ...response, requestParams: meta.params };
			}
		};
	});
}
