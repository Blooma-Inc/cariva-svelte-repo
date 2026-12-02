import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { patients } from '$lib/hooks/patients/fetch-key-factory';

export const vitals = {
	patientAll(tenantUid: string, patientUid: string) {
		return [...patients.all(tenantUid), 'vitals-history', patientUid] as const;
	},
	patient(scope: PatientVitalsScope, params: PatientVitalsParams) {
		return {
			path: `${patients.getPatient(scope.patientUid, scope.tenantUid).path}/vitals`,
			params,
			keys: (session: string) =>
				[
					...vitals.patientAll(scope.tenantUid, scope.patientUid),
					scope.linkUid,
					params,
					session
				] as const
		};
	},
	all(scope: VitalsScope) {
		return [
			...encounters.all(scope.tenantUid, scope.branchUid),
			'vitals',
			scope.encounterUid,
			scope.patientUid
		] as const;
	},
	read(scope: VitalsScope, kind: keyof VitalsReadResults, params: object = {}) {
		const encounter = encounters.workspace(
			scope.tenantUid,
			scope.branchUid,
			'detail',
			{},
			scope.encounterUid
		);
		return {
			path: `${encounter.path}/vitals${kind === 'list' ? '' : `/${kind}`}`,
			params,
			keys: (session: string) => [...vitals.all(scope), kind, params, session] as const
		};
	}
};
