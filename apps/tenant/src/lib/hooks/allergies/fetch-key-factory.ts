import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
export const allergies = {
	all(scope: AllergyScope) {
		return ['allergies', scope.tenantUid, scope.patientUid, scope.linkUid] as const;
	},
	read(
		scope: AllergyScope,
		kind: 'list' | 'detail' | 'history' | 'reviews',
		params: object = {},
		uid = ''
	) {
		const base = `/patients/${scope.patientUid}`;
		const path =
			kind === 'reviews'
				? `${base}/allergy-reviews`
				: `${base}/allergies${kind === 'list' ? '' : `/${uid}${kind === 'history' ? '/history' : ''}`}`;
		return {
			path,
			params,
			keys: (session: string) => [...allergies.all(scope), kind, uid, params, session] as const
		};
	},
	write(scope: AllergyEncounterScope, operation: AllergyOperation, uid = '') {
		const base = encounters.workspace(
			scope.tenantUid,
			scope.branchUid,
			'detail',
			{},
			scope.encounterUid
		).path;
		return operation === 'review'
			? `${base}/allergy-reviews`
			: `${base}/allergies${operation === 'create' ? '' : `/${uid}${operation === 'entered_in_error' ? '/entered-in-error' : ''}`}`;
	}
};
