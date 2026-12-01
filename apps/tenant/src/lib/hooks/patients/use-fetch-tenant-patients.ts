import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { patients } from './fetch-key-factory';
import { stores } from '$lib/store/index.svelte';
import { patientSession } from '$lib/utils/patient-registration';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
export function useFetchTenantPatients(
	params: PatientSearchParams,
	enabled = true
): QueryHookResponse<CarivaServerResp<LinkedTenantPatientItem[], OffsetPagination> | undefined> {
	const query = createQuery(() => {
		const tenant = stores.AppStore.currentTenant.uid ?? '';
		const viewer = patientSession(stores);
		const meta = patients.getTenantPatients(params, tenant);
		const allowed = () =>
			!!viewer &&
			viewer === patientSession(stores) &&
			stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ) &&
			JSON.stringify(meta.params) === JSON.stringify({ ...params });
		return {
			queryKey: [...meta.keys(), viewer],
			meta,
			enabled: browser && enabled && allowed(),
			staleTime: 0,
			retry: false,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your patient access or session changed.');
				const response = (
					await server.get<CarivaServerResp<LinkedTenantPatientItem[], OffsetPagination>>(
						meta.path,
						{ params: meta.params, signal }
					)
				).data;
				if (
					!allowed() ||
					response.data.some(
						(row) => row.tenant_uid !== tenant || row.patient.uid !== row.patient_uid
					)
				)
					throw new Error('Patient records do not match the current tenant.');
				return response;
			}
		};
	});
	return {
		get data() {
			return query.data;
		},
		get isLoading() {
			return query.isFetching;
		},
		get error() {
			return query.error;
		},
		get status() {
			return query.status;
		},
		refetch: query.refetch
	};
}
