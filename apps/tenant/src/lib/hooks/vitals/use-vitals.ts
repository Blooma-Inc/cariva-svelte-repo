import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { canAccessVitals, matchesVitals, sameVitalsScope, vitalsSession } from '$lib/utils/vitals';
import { vitals } from './fetch-key-factory';

export function useVitalsRead<K extends keyof VitalsReadResults>(
	scope: () => VitalsScope,
	kind: K,
	params: () => object = () => ({}),
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = vitalsSession(stores);
		const meta = vitals.read(context, kind, { ...params() });
		const allowed = () =>
			enabled() &&
			sameVitalsScope(context, scope()) &&
			session === vitalsSession(stores) &&
			canAccessVitals(stores, context, kind === 'list' ? 'read' : 'create');
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: kind === 'eligibility' ? 0 : 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your vitals access or encounter session changed.');
				const response = (
					await server.get<CarivaServerResp<VitalsReadResults[K], OffsetPagination | null>>(
						meta.path,
						{ params: meta.params, signal }
					)
				).data;
				if (
					!allowed() ||
					(kind === 'list' &&
						(!Array.isArray(response.data) ||
							(response.data as VitalsItem[]).some((row) => !matchesVitals(row, context))))
				)
					throw new Error('Vitals data does not match this encounter session.');
				return { ...response, requestParams: meta.params };
			}
		};
	});
}
