import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import {
	canAccessInvestigations,
	canReadInvestigationCatalogue,
	investigationSession,
	matchesInvestigation,
	sameInvestigationScope
} from '$lib/utils/investigations';
import { investigations } from './fetch-key-factory';
import { InvestigationCatalogueQuerySchema } from '$lib/validators/investigations';

export function useInvestigations(
	scope: () => InvestigationScope,
	params: () => { limit: number; offset: number } = () => ({ limit: 10, offset: 0 }),
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = investigationSession(stores);
		const meta = investigations.list(context, { ...params() });
		const allowed = () =>
			enabled() &&
			session === investigationSession(stores) &&
			sameInvestigationScope(context, scope()) &&
			canAccessInvestigations(stores, context);
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your investigation access or session changed.');
				const response = (
					await server.get<CarivaServerResp<InvestigationOrderPage, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				if (
					!allowed() ||
					!Array.isArray(response.data?.items) ||
					response.data.items.some((item) => !matchesInvestigation(item, context))
				)
					throw new Error('Investigation orders do not match this authorized encounter session.');
				return response;
			}
		};
	});
}

export function useInvestigationDetail(
	scope: () => InvestigationScope,
	uid: () => string,
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const orderUid = uid();
		const session = investigationSession(stores);
		const meta = investigations.detail(context, orderUid);
		const allowed = () =>
			enabled() &&
			!!orderUid &&
			orderUid === uid() &&
			session === investigationSession(stores) &&
			sameInvestigationScope(context, scope()) &&
			canAccessInvestigations(stores, context, 'detail');
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your investigation access or session changed.');
				const response = (
					await server.get<CarivaServerResp<InvestigationOrderItem>>(meta.path, { signal })
				).data;
				if (
					!allowed() ||
					!matchesInvestigation(response.data, context) ||
					response.data.uid !== orderUid
				)
					throw new Error('The investigation does not match this authorized encounter session.');
				return response;
			}
		};
	});
}

export function useInvestigationCatalogue(
	params: () => { q: string; limit: number; offset: number },
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const tenant = stores.AppStore.currentTenant.uid ?? '';
		const session = investigationSession(stores);
		const meta = investigations.catalogue(tenant, session, { ...params(), selectable_only: true });
		const validQuery = InvestigationCatalogueQuerySchema.safeParse(meta.params).success;
		const allowed = () =>
			enabled() &&
			validQuery &&
			tenant === stores.AppStore.currentTenant.uid &&
			session === investigationSession(stores) &&
			canReadInvestigationCatalogue(stores);
		return {
			queryKey: meta.keys(),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 60_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your investigation catalogue access changed.');
				const response = (
					await server.get<CarivaServerResp<InvestigationCataloguePage, OffsetPagination>>(
						meta.path,
						{ params: meta.params, signal }
					)
				).data;
				if (
					!allowed() ||
					typeof response.data?.ready !== 'boolean' ||
					!Array.isArray(response.data.items) ||
					response.data.items.some(
						(item) =>
							!item.uid || !item.is_active || !item.is_selectable || !item.definition?.version
					)
				)
					throw new Error('The investigation catalogue returned unavailable entries.');
				return { ...response, requestParams: meta.params };
			}
		};
	});
}
