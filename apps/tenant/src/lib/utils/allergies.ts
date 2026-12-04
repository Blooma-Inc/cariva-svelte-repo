import type { RootStore } from '$lib/store/index.svelte';
import { decodeJwt } from 'jose';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters } from './encounter-workspace';

type Context = Pick<RootStore, 'AuthStore' | 'AppStore' | 'PermissionStore'>;
const grants = {
	create: PERMISSIONS.ALLERGIES_CREATE,
	update: PERMISSIONS.ALLERGIES_UPDATE,
	entered_in_error: PERMISSIONS.ALLERGIES_UPDATE,
	review: PERMISSIONS.ALLERGIES_REVIEW
};
export function allergySession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				...[
					PERMISSIONS.PATIENTS_READ,
					PERMISSIONS.ALLERGIES_READ,
					PERMISSIONS.ENCOUNTERS_READ,
					...Object.values(grants)
				].map((p) => root.PermissionStore.can(p))
			])
		: '';
}
export function canReadAllergies(root: Context, scope?: AllergyScope) {
	try {
		if (
			decodeJwt<{ user: { tenant_uid?: string } }>(root.AuthStore.accessToken).user?.tenant_uid !==
			root.AppStore.currentTenant.uid
		)
			return false;
	} catch {
		return false;
	}
	return Boolean(
		root.AuthStore.sessionKey &&
		root.AppStore.currentTenant.uid &&
		root.PermissionStore.can(PERMISSIONS.PATIENTS_READ) &&
		root.PermissionStore.can(PERMISSIONS.ALLERGIES_READ) &&
		(!scope ||
			(scope.tenantUid === root.AppStore.currentTenant.uid && scope.patientUid && scope.linkUid))
	);
}
export function canWriteAllergies(
	root: Context,
	scope: AllergyEncounterScope,
	operation: AllergyOperation
) {
	return (
		canReadAllergies(root, scope) &&
		!!scope.encounterUid &&
		canReadEncounters(root, scope.branchUid) &&
		root.PermissionStore.can(grants[operation])
	);
}
export function sameAllergyScope(a: AllergyScope, b: AllergyScope) {
	return a.tenantUid === b.tenantUid && a.patientUid === b.patientUid && a.linkUid === b.linkUid;
}
export function matchesAllergy(item: AllergyItem | AllergyEventItem, scope: AllergyScope) {
	return (
		item.tenant_uid === scope.tenantUid &&
		item.patient_uid === scope.patientUid &&
		item.patient_tenant_link_uid === scope.linkUid
	);
}
export function allergyLabel(value: string) {
	return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ').replaceAll('-', ' ');
}
export function allergyBranchLabel(root: Context, uid: string) {
	return (
		root.AuthStore.user.branch_assignments?.find((assignment) => assignment.branch.uid === uid)
			?.branch.name ?? 'Branch name unavailable'
	);
}
export const assessmentLabels: Record<AllergySummary['assessment_state'], string> = {
	not_assessed: 'Not assessed',
	no_known_allergies: 'No known allergies',
	unable_to_ascertain: 'Unable to ascertain',
	allergies_recorded: 'Allergy risks recorded'
};
export function allergyPatch(
	input: Omit<CreateAllergy, 'expected_list_revision'>,
	original: AllergyItem,
	listRevision: number,
	reason: string
): UpdateAllergy {
	const patch: UpdateAllergy = {
		expected_revision: original.revision,
		expected_list_revision: listRevision
	};
	for (const field of [
		'substance',
		'category',
		'mechanism',
		'clinical_status',
		'verification_status',
		'criticality',
		'onset_date',
		'onset_text',
		'last_occurrence',
		'information_source',
		'notes',
		'reactions'
	] as const) {
		const value = input[field] ?? (field === 'reactions' ? [] : null);
		if (
			JSON.stringify(value) !==
			JSON.stringify(original[field] ?? (field === 'reactions' ? [] : null))
		)
			Object.assign(patch, { [field]: value });
	}
	if (reason.trim()) patch.reason = reason.trim();
	return patch;
}
