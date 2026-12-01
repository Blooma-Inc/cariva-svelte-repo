import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import { corrections } from './fetch-key-factory';
import { correctionSession, canReadCorrections } from '$lib/utils/identity-corrections';
import server from '$lib/requests';
export function useCorrections(
	patient: () => string,
	params: () => { status?: string; offset: number; limit: number }
) {
	return createQuery(() => {
		const session = correctionSession(stores),
			uid = patient(),
			meta = corrections.list(session, uid, params());
		const allowed = () =>
			!!session &&
			!!uid &&
			session === correctionSession(stores) &&
			uid === patient() &&
			canReadCorrections(stores);
		return {
			queryKey: meta.keys(),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Correction request access changed.');
				const result = (
					await server.get<CarivaServerResp<IdentityCorrectionPage>>(meta.path, {
						params: meta.params,
						signal
					})
				).data.data;
				if (!allowed() || result.items.some((item) => item.patient_uid !== uid))
					throw new Error('Correction request access changed.');
				return result;
			}
		};
	});
}
