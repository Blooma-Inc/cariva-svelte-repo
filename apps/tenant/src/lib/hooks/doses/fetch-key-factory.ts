import { MEDICATION_ADMINISTRATIONS } from '$lib/constants/api';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';

const encounterPath = ({ tenantUid, branchUid }: DoseScope, encounter: string) =>
	encounters.workspace(tenantUid, branchUid, 'detail', {}, encounter).path;
export const doses = {
	all: ({ tenantUid, branchUid }: DoseScope) =>
		[MEDICATION_ADMINISTRATIONS.BRANCH, tenantUid, branchUid] as const,
	records(scope: DoseScope, encounter: string, params: object = {}) {
		return {
			path: `${encounterPath(scope, encounter)}/medication-administrations`,
			params: { limit: 100, offset: 0, ...params },
			keys: () => [...doses.all(scope), 'records', encounter, params] as const
		};
	},
	round(scope: DoseScope, ward: string, period: string) {
		return {
			path: `${MEDICATION_ADMINISTRATIONS.BRANCH.replace(':branch_uid', scope.branchUid)}/doses`,
			keys: () => [...doses.all(scope), 'round', ward, period] as const
		};
	},
	order(scope: DoseScope, encounter: string, prescription: string) {
		return {
			path: `${encounterPath(scope, encounter)}/prescriptions/${prescription}`,
			keys: () => [...doses.all(scope), 'order', prescription] as const
		};
	},
	allergies(scope: DoseScope, patient: string, revision: number | null) {
		return {
			path: `/patients/${patient}/allergies`,
			params: { limit: 100, offset: 0, view: 'current' },
			keys: () => [...doses.all(scope), 'allergies', patient, revision] as const
		};
	},
	mutation(scope: DoseScope, attempt: DoseAttempt) {
		return attempt.operation === 'record'
			? `${doses.order(scope, attempt.encounterUid, attempt.prescriptionUid).path}/administrations`
			: `${doses.records(scope, attempt.item.encounter_uid).path}/${attempt.item.uid}/correct`;
	}
};
