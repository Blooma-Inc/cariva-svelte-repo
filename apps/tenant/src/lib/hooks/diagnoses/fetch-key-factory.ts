import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
export const diagnoses = {
	all(scope: DiagnosisScope) {
		return [
			...encounters.all(scope.tenantUid, scope.branchUid),
			'diagnoses',
			scope.encounterUid,
			scope.patientUid,
			scope.linkUid
		] as const;
	},
	list(scope: DiagnosisScope, params: object = {}) {
		const encounter = encounters.workspace(
			scope.tenantUid,
			scope.branchUid,
			'detail',
			{},
			scope.encounterUid
		);
		return {
			path: `${encounter.path}/diagnoses`,
			params,
			keys: (session: string) => [...diagnoses.all(scope), params, session] as const
		};
	},
	catalog<T extends object>(tenant: string, session: string, params: T) {
		return {
			path: '/diagnosis-codes',
			params,
			keys: () => ['diagnosis-codes', tenant, session, params] as const
		};
	}
};
