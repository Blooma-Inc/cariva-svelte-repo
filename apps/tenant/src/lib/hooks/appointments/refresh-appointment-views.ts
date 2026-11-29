import type { QueryClient } from '@tanstack/svelte-query';
import { appointments } from './fetch-key-factory';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
export async function refreshAppointmentViews(
	client: QueryClient,
	tenantUid: string,
	branchUid: string,
	encounterStarted = false
) {
	await Promise.all([
		client.invalidateQueries({ queryKey: appointments.all(tenantUid, branchUid) }),
		...(encounterStarted
			? [client.invalidateQueries({ queryKey: encounters.all(tenantUid, branchUid) })]
			: [])
	]);
}
