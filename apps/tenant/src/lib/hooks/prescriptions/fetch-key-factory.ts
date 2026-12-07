import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
export const prescriptions = {
	catalogueAll(tenant: string, session: string) {
		return ['medication-catalogue', tenant, session] as const;
	},
	all(scope: PrescriptionScope) {
		return [
			...encounters.all(scope.tenantUid, scope.branchUid),
			'prescriptions',
			scope.encounterUid,
			scope.patientUid,
			scope.linkUid
		] as const;
	},
	read(
		scope: PrescriptionScope,
		kind: 'list' | 'detail' | 'context',
		params: object = {},
		uid = ''
	) {
		const base = encounters.workspace(
			scope.tenantUid,
			scope.branchUid,
			'detail',
			{},
			scope.encounterUid
		).path;
		return {
			path:
				kind === 'context'
					? `${base}/prescribing-context`
					: `${base}/prescriptions${kind === 'detail' ? `/${uid}` : ''}`,
			params,
			keys: (session: string) => [...prescriptions.all(scope), kind, uid, params, session] as const
		};
	},
	catalogue(
		tenant: string,
		session: string,
		kind: 'list' | 'detail' | 'options',
		params: object = {},
		uid = ''
	) {
		return {
			path: `/medication-catalogue${kind === 'options' ? '/options' : kind === 'detail' ? `/${uid}` : ''}`,
			params,
			keys: () => [...prescriptions.catalogueAll(tenant, session), kind, uid, params] as const
		};
	}
};
