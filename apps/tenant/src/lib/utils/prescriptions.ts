import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters, encounterViewer } from './encounter-workspace';
import { sameNoteScope, noteActor } from './clinical-notes';
type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const grants = {
	read: PERMISSIONS.PRESCRIPTIONS_READ,
	create: PERMISSIONS.PRESCRIPTIONS_CREATE,
	cancel: PERMISSIONS.PRESCRIPTIONS_CANCEL,
	entered_in_error: PERMISSIONS.PRESCRIPTIONS_CORRECT
};
export function prescriptionSession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				encounterViewer(root),
				root.PermissionStore.can(PERMISSIONS.PATIENTS_READ),
				root.PermissionStore.can(PERMISSIONS.ALLERGIES_READ),
				...Object.values(grants).map((p) => root.PermissionStore.can(p))
			])
		: '';
}
export function canAccessPrescriptions(
	root: Context,
	scope: PrescriptionScope,
	operation: keyof typeof grants = 'read'
) {
	return Boolean(
		prescriptionSession(root) &&
		noteActor(root) &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		scope.patientUid &&
		scope.linkUid &&
		scope.encounterUid &&
		canReadEncounters(root, scope.branchUid) &&
		root.PermissionStore.can(grants.read) &&
		root.PermissionStore.can(grants[operation]) &&
		(operation !== 'create' ||
			(root.PermissionStore.can(PERMISSIONS.PATIENTS_READ) &&
				root.PermissionStore.can(PERMISSIONS.ALLERGIES_READ)))
	);
}
export const samePrescriptionScope = sameNoteScope;
export function matchesPrescription(item: PrescriptionItem, scope: PrescriptionScope) {
	return (
		item.tenant_uid === scope.tenantUid &&
		item.patient_uid === scope.patientUid &&
		item.patient_tenant_link_uid === scope.linkUid &&
		item.source_branch_uid === scope.branchUid &&
		item.source_encounter_uid === scope.encounterUid &&
		item.revision > 0
	);
}
export function canActOnPrescription(
	root: Context,
	scope: PrescriptionScope,
	item: PrescriptionItem,
	action: 'cancel' | 'entered_in_error'
) {
	return (
		canAccessPrescriptions(root, scope, action) &&
		matchesPrescription(item, scope) &&
		item.status === 'prescribed' &&
		item.allowed_actions.includes(action)
	);
}
export function prescriptionLabel(status: string) {
	return status === 'entered-in-error'
		? 'Entered in error'
		: status === 'prescribed'
			? 'Prescribed'
			: 'Cancelled';
}
