import { decodeJwt } from 'jose';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters } from './encounter-workspace';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const grants = {
	read: PERMISSIONS.CLINICAL_NOTES_READ,
	create: PERMISSIONS.CLINICAL_NOTES_CREATE,
	update: PERMISSIONS.CLINICAL_NOTES_UPDATE,
	discard: PERMISSIONS.CLINICAL_NOTES_UPDATE,
	finalize: PERMISSIONS.CLINICAL_NOTES_FINALIZE
};

export function noteActor(root: Context) {
	try {
		return decodeJwt<{ user: { uid: string } }>(root.AuthStore.accessToken).user.uid;
	} catch {
		return '';
	}
}

export function noteSession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				root.PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ),
				...Object.values(grants).map((p) => root.PermissionStore.can(p))
			])
		: '';
}

export function canAccessNotes(
	root: Context,
	scope: ClinicalNoteScope,
	operation: keyof typeof grants = 'read'
) {
	return Boolean(
		noteSession(root) &&
		noteActor(root) &&
		scope.linkUid &&
		scope.patientUid &&
		scope.encounterUid &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		canReadEncounters(root, scope.branchUid) &&
		root.PermissionStore.can(grants[operation]) &&
		(operation !== 'finalize' || root.PermissionStore.can(PERMISSIONS.CLINICAL_NOTES_READ))
	);
}

export function sameNoteScope(a: ClinicalNoteScope, b: ClinicalNoteScope) {
	return (
		a.tenantUid === b.tenantUid &&
		a.branchUid === b.branchUid &&
		a.patientUid === b.patientUid &&
		a.encounterUid === b.encounterUid &&
		a.linkUid === b.linkUid
	);
}

export function matchesNote(item: ClinicalNoteSummary, scope: ClinicalNoteScope) {
	return Boolean(
		item?.uid &&
		item.tenant_uid === scope.tenantUid &&
		item.branch_uid === scope.branchUid &&
		item.patient_uid === scope.patientUid &&
		item.encounter_uid === scope.encounterUid &&
		item.patient_tenant_link_uid === scope.linkUid &&
		Number.isInteger(item.version) &&
		item.version > 0 &&
		['draft', 'final', 'discarded'].includes(item.state)
	);
}

export function canActOnNote(
	root: Context,
	scope: ClinicalNoteScope,
	item: ClinicalNoteSummary,
	action: ClinicalNoteAction
) {
	return (
		canAccessNotes(root, scope, action) &&
		matchesNote(item, scope) &&
		item.state === 'draft' &&
		item.author_uid === noteActor(root) &&
		(item.allowed_actions ?? []).includes(action)
	);
}
