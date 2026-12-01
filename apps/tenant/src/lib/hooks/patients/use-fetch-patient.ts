import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { patients } from './fetch-key-factory';
import { patientSession } from '$lib/utils/patient-registration';
import server from '$lib/requests';
export function useFetchPatient(patientUid: () => string) {
	return createQuery(() => {
		const uid = patientUid(),
			tenant = stores.AppStore.currentTenant.uid ?? '',
			viewer = patientSession(stores);
		const meta = patients.getPatient(uid, tenant);
		const allowed = () =>
			!!viewer &&
			!!uid &&
			uid === patientUid() &&
			viewer === patientSession(stores) &&
			stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ);
		return {
			queryKey: [...meta.keys(), viewer],
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your patient access or session changed.');
				const response = (
					await server.get<CarivaServerResp<LinkedTenantPatientDetails>>(meta.path, { signal })
				).data;
				if (
					!allowed() ||
					response.data.tenant_uid !== tenant ||
					response.data.patient_uid !== uid ||
					response.data.patient.uid !== uid
				)
					throw new Error('Patient record does not match the current tenant.');
				return response.data;
			}
		};
	});
}
