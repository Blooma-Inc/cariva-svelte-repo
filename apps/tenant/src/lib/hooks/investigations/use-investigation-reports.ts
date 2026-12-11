import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import {
	investigationSession,
	canAccessInvestigations,
	canReadPrivateReports,
	sameInvestigationScope
} from '$lib/utils/investigations';
import { investigations } from './fetch-key-factory';

export function useInvestigationReports(
	scope: () => InvestigationCareContext,
	params: () => { limit: number; offset: number }
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = investigationSession(stores);
		const meta = investigations.reports(context, { ...params() });
		const allowed = () =>
			session === investigationSession(stores) &&
			sameInvestigationScope(context, scope()) &&
			context.orderUid === scope().orderUid &&
			canAccessInvestigations(stores, context, 'detail');
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your result access changed.');
				const response = (
					await server.get<CarivaServerResp<InvestigationReportItem[], OffsetPagination>>(
						meta.path,
						{ params: meta.params, signal }
					)
				).data;
				if (
					!allowed() ||
					!Array.isArray(response.data) ||
					response.data.some(
						(report) =>
							!report.uid ||
							report.order_uid !== context.orderUid ||
							!Number.isInteger(report.revision) ||
							report.revision < 1 ||
							(!report.is_released && !canReadPrivateReports(stores, context.branchUid))
					)
				)
					throw new Error('Reports do not match this authorized patient session.');
				return response;
			}
		};
	});
}
