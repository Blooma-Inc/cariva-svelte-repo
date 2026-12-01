import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import { profileEditSession, matchesProfile } from '$lib/utils/patient-profile-edit';
import server from '$lib/requests';
import { patients } from './fetch-key-factory';

export function usePatientProfile(patient: string, link: string, session: string) {
	return createQuery(() => {
		const meta = patients.profile(patient, stores.AppStore.currentTenant.uid ?? '');
		const allowed = () => !!session && session === profileEditSession(stores);
		return {
			queryKey: [...meta.keys(), session],
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your patient access or session changed.');
				const result = (
					await server.get<CarivaServerResp<TenantPatientProfile>>(meta.path, { signal })
				).data.data;
				if (!allowed() || !matchesProfile(result, patient, link))
					throw new Error('Profile does not match this patient and tenant.');
				return result;
			}
		};
	});
}
