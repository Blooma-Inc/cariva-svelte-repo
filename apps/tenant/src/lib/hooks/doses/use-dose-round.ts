import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { DoseItemSchema } from '$lib/validators/doses';
import { canReadRound, doseSession } from '$lib/utils/doses';
import { loadAllDoses, roundWindow, type RoundPeriod } from '$lib/utils/round';
import { doses } from './fetch-key-factory';

export function useDoseRound(
	scope: () => DoseScope,
	filters: () => { ward: string; period: RoundPeriod; timezone: string }
) {
	return createQuery(() => {
		const context = { ...scope() },
			{ ward, period, timezone } = filters(),
			session = doseSession(stores),
			meta = doses.round(context, ward, period);
		const allowed = () => session === doseSession(stores) && canReadRound(stores, context);
		return {
			queryKey: [...meta.keys(), session],
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			refetchInterval: 60_000,
			refetchOnWindowFocus: true,
			networkMode: 'always',
			notifyOnChangeProps: 'all',
			queryFn: async ({ signal }) => {
				const load = (params: object) =>
					loadAllDoses(async (offset) => {
						if (!allowed()) throw new Error('Your medication access or session changed.');
						const { data } = await server.get<CarivaServerResp<unknown, OffsetPagination>>(
							meta.path,
							{ params: { ...params, ward_uid: ward || undefined, limit: 100, offset }, signal }
						);
						if (!allowed()) throw new Error('Your medication access or session changed.');
						return { items: z.array(DoseItemSchema).parse(data.data), total: data.meta.total };
					});
				const { from, to } = roundWindow(period, timezone);
				const [scheduled, asNeeded] = await Promise.all([
					load({
						kind: 'scheduled',
						from,
						to: new Date(Date.parse(to) + 60_000).toISOString()
					}),
					load({ kind: 'as_needed' })
				]);
				return { scheduled, asNeeded };
			}
		};
	});
}
