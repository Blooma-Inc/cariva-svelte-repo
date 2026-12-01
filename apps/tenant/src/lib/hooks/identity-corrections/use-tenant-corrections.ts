import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import { corrections } from './fetch-key-factory';
import { correctionSession, canReadCorrections } from '$lib/utils/identity-corrections';
import {
	tenantCorrectionPage,
	tenantCorrectionParams,
	type TenantCorrectionParams
} from '$lib/utils/tenant-correction-requests';
import server from '$lib/requests';

export function useTenantCorrections(params: () => TenantCorrectionParams) {
	return createQuery(() => {
		const session = correctionSession(stores);
		const meta = corrections.tenantList(session, params());
		const allowed = () =>
			!!session && session === correctionSession(stores) && canReadCorrections(stores);
		return {
			queryKey: meta.keys(),
			meta,
			enabled: browser && allowed() && tenantCorrectionParams.safeParse(meta.params).success,
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Correction request access changed.');
				const filters = tenantCorrectionParams.parse(meta.params);
				const response = await server.get<CarivaServerResp<unknown>>(meta.path, {
					params: filters,
					signal
				});
				if (!allowed()) throw new Error('Correction request access changed.');
				const result = tenantCorrectionPage.parse(response.data.data);
				if (
					result.items.some(
						(item) =>
							(filters.patient_uid && item.patient_uid !== filters.patient_uid) ||
							(filters.status && item.status !== filters.status)
					)
				)
					throw new Error('Correction request scope changed.');
				return result;
			}
		};
	});
}
