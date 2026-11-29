import { ENCOUNTERS } from '$lib/constants/api';

export const encounters = {
	all: (tenantUid: string | undefined, branchUid: string) =>
		[ENCOUNTERS.ALL, tenantUid, branchUid] as const,
	getTypes(tenant_uid: string | undefined) {
		return {
			path: ENCOUNTERS.TYPES,
			keys: () => [ENCOUNTERS.TYPES, tenant_uid] as const
		};
	},
	getPatientEncounters(
		tenant_uid: string | undefined,
		branch_uid: string,
		patient_uid: string,
		params: Partial<CarivaBaseQueryParams> = {}
	) {
		const queryParams = { ...params, patient_uid };
		return {
			path: ENCOUNTERS.ALL.replace(':branch_uid', branch_uid),
			params: queryParams,
			keys: () => [...encounters.all(tenant_uid, branch_uid), queryParams] as const
		};
	}
};
