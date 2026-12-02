import { encounters } from '$lib/hooks/encounters/fetch-key-factory';

export const clinicalNotes = {
	all(scope: ClinicalNoteScope) {
		return [
			...encounters.all(scope.tenantUid, scope.branchUid),
			'clinical-notes',
			scope.encounterUid,
			scope.patientUid,
			scope.linkUid
		] as const;
	},
	read(scope: ClinicalNoteScope, kind: keyof ClinicalNoteReads, params: object = {}, noteUid = '') {
		const encounter = encounters.workspace(
			scope.tenantUid,
			scope.branchUid,
			'detail',
			{},
			scope.encounterUid
		);
		return {
			path: `${encounter.path}/clinical-notes${kind === 'eligibility' ? '/eligibility' : kind === 'detail' ? `/${noteUid}` : ''}`,
			params,
			keys: (session: string) =>
				[...clinicalNotes.all(scope), kind, noteUid, params, session] as const
		};
	}
};
