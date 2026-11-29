import { ENCOUNTERS } from '$lib/constants/api';

const branchPath = (branch: string) => ENCOUNTERS.ALL.replace(':branch_uid', branch);
export const encounters = {
	mutation(tenant: string, branch: string, uid: string, action: EncounterAction) {
		const meta = encounters.workspace(tenant, branch, 'detail', {}, uid);
		return { path: `${meta.path}/${action === 'assign_practitioner' ? 'practitioner' : 'status'}` };
	},
	workspace(
		tenant: string,
		branch: string,
		kind: 'list' | 'detail' | 'context' | 'practitioners' | 'history' | 'practitioner-history',
		params: object = {},
		uid = ''
	) {
		const suffix =
			kind === 'list'
				? ''
				: kind === 'detail'
					? `/${uid}`
					: kind === 'history' || kind === 'practitioner-history'
						? `/${uid}/${kind}`
						: `/${kind}`;
		return {
			path: `${branchPath(branch)}${suffix}`,
			params,
			keys: () => [...encounters.all(tenant, branch), kind, uid, params] as const
		};
	},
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
