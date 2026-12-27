import { ADMISSIONS } from '$lib/constants/api';

export const admissions = {
	all: (tenant: string, branch: string) => [ADMISSIONS.BRANCH, tenant, branch] as const,
	read(scope: AdmissionScope, kind: 'list' | 'detail', params: object = {}, uid = '') {
		const path = ADMISSIONS.BRANCH.replace(':branch_uid', scope.branchUid);
		return {
			path: kind === 'detail' ? `${path}/${uid}` : path,
			params,
			keys: (session: string) =>
				[...admissions.all(scope.tenantUid, scope.branchUid), kind, uid, params, session] as const
		};
	},
	mutation(scope: AdmissionScope, operation: AdmissionAttempt['operation'], uid = '') {
		return operation === 'admit'
			? admissions.read(scope, 'list').path
			: `${admissions.read(scope, 'detail', {}, uid).path}/${operation === 'release' ? 'bed/release' : operation}`;
	}
};
