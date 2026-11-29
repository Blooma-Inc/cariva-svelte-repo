import { appointments } from '$lib/hooks/appointments/fetch-key-factory';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { PATIENTS, ADMISSIONS } from '$lib/constants/api';

export const patients = {
	overview(
		tenant: string,
		branch: string,
		patient: string,
		kind: 'encounters' | 'appointments' | 'admissions'
	) {
		const params = { patient_uid: patient, limit: 10, offset: 0 };
		const meta =
			kind === 'encounters'
				? encounters.workspace(tenant, branch, 'list', params)
				: kind === 'appointments'
					? appointments.list(tenant, branch, { ...params, status: 'booked' })
					: {
							path: ADMISSIONS.BRANCH.replace(':branch_uid', branch),
							params: { ...params, status: 'admitted' },
							keys: () => [ADMISSIONS.BRANCH, tenant, branch] as const
						};
		return {
			...meta,
			keys: () =>
				[
					...(kind === 'encounters'
						? encounters.all(tenant, branch)
						: kind === 'appointments'
							? appointments.all(tenant, branch)
							: meta.keys()),
					'patient-overview',
					patient,
					kind
				] as const
		};
	},
	getTenantPatients(params: PatientSearchParams) {
		return {
			path: PATIENTS.ALL,
			keys: () => [PATIENTS.ALL] as const,
			params
		};
	},

	getPatient(patient_uid: string) {
		return {
			path: PATIENTS.SINGLE.replace(':uid', patient_uid),
			keys: () => [PATIENTS.ALL, PATIENTS.SINGLE, patient_uid]
		};
	},

	getRegistrySearch(params: PatientRegistrySearchParams) {
		return {
			path: PATIENTS.REGISTRY_SEARCH,
			keys: () => [PATIENTS.REGISTRY_SEARCH] as const,
			params
		};
	}
};
