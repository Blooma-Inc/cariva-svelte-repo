import type { QueryClient } from '@tanstack/svelte-query';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { doses } from './fetch-key-factory';

export async function refreshDoseViews(
	client: Pick<QueryClient, 'invalidateQueries'>,
	scope: DoseScope
) {
	await Promise.all(
		[doses.all(scope), encounters.all(scope.tenantUid, scope.branchUid)].map((queryKey) =>
			client.invalidateQueries({ queryKey })
		)
	);
}
