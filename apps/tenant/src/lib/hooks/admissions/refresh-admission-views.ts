import type { QueryClient } from '@tanstack/svelte-query';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { facility } from '$lib/hooks/facility/fetch-key-factory';
import { admissions } from './fetch-key-factory';

export async function refreshAdmissionViews(
	client: Pick<QueryClient, 'invalidateQueries'>,
	{ tenantUid, branchUid }: AdmissionScope
) {
	await Promise.all(
		[
			admissions.all(tenantUid, branchUid),
			encounters.all(tenantUid, branchUid),
			facility.getOverview(branchUid).keys(),
			facility.allBeds(branchUid)
		].map((queryKey) => client.invalidateQueries({ queryKey }))
	);
}
