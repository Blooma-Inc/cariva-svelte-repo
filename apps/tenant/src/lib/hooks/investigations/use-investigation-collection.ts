import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { investigationSession, canReadInvestigationCollection } from '$lib/utils/investigations';
import { investigations } from './fetch-key-factory';

export function useInvestigationCollection(
	scope: () => InvestigationCollectionScope,
	params: () => InvestigationCollectionParams,
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = investigationSession(stores);
		const meta = investigations.collection(context, { ...params() });
		const allowed = () =>
			enabled() &&
			session === investigationSession(stores) &&
			JSON.stringify(context) === JSON.stringify(scope()) &&
			canReadInvestigationCollection(stores, context);
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your investigation history access changed.');
				const response = (
					await server.get<CarivaServerResp<InvestigationOrderPage, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				if (
					!allowed() ||
					!Array.isArray(response.data?.items) ||
					response.data.items.some(
						(item) =>
							!item.uid ||
							item.tenant_uid !== context.tenantUid ||
							!Number.isInteger(item.revision) ||
							item.revision < 1 ||
							(context.kind === 'patient'
								? item.patient?.uid !== context.patientUid ||
									item.patient_tenant_link_uid !== context.linkUid
								: item.source_branch_uid !== context.branchUid)
					)
				)
					throw new Error('Investigations do not match this authorized history context.');
				return response;
			}
		};
	});
}
