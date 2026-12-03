import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters, encounterViewer } from './encounter-workspace';
import { sameNoteScope } from './clinical-notes';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const grants = {
	read: PERMISSIONS.DIAGNOSES_READ,
	create: PERMISSIONS.DIAGNOSES_CREATE,
	update: PERMISSIONS.DIAGNOSES_UPDATE,
	entered_in_error: PERMISSIONS.DIAGNOSES_UPDATE
};
export function diagnosisSession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				encounterViewer(root),
				...Object.values(grants).map((p) => root.PermissionStore.can(p))
			])
		: '';
}
export function canAccessDiagnoses(
	root: Context,
	scope: DiagnosisScope,
	operation: keyof typeof grants = 'read'
) {
	return Boolean(
		diagnosisSession(root) &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		scope.patientUid &&
		scope.linkUid &&
		scope.encounterUid &&
		canReadEncounters(root, scope.branchUid) &&
		root.PermissionStore.can(grants[operation])
	);
}
export const sameDiagnosisScope = sameNoteScope;
export function matchesDiagnosis(item: DiagnosisItem, scope: DiagnosisScope) {
	return Boolean(
		item?.uid &&
		item.tenant_uid === scope.tenantUid &&
		item.branch_uid === scope.branchUid &&
		item.encounter_uid === scope.encounterUid &&
		item.source_encounter_uid === scope.encounterUid &&
		item.patient_uid === scope.patientUid &&
		item.patient_tenant_link_uid === scope.linkUid &&
		item.encounter_diagnosis_uid &&
		Number.isInteger(item.revision) &&
		item.revision > 0 &&
		Number.isInteger(item.relationship_revision) &&
		item.relationship_revision > 0
	);
}
export function canActOnDiagnosis(
	root: Context,
	scope: DiagnosisScope,
	item: DiagnosisItem,
	action: 'update' | 'entered_in_error'
) {
	return (
		canAccessDiagnoses(root, scope, action) &&
		matchesDiagnosis(item, scope) &&
		item.verification_status !== 'entered-in-error' &&
		(item.allowed_actions ?? []).includes(action)
	);
}
export const clinicalStatuses = [
	'active',
	'recurrence',
	'relapse',
	'inactive',
	'remission',
	'resolved',
	'unknown'
] as const;
export const verificationStatuses = [
	'unconfirmed',
	'provisional',
	'differential',
	'confirmed',
	'refuted'
] as const;
export function diagnosisLabel(value: string) {
	return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');
}
export function diagnosisPatch(
	input: CreateDiagnosis,
	original: DiagnosisItem,
	primary?: DiagnosisItem
): UpdateDiagnosis {
	const payload: UpdateDiagnosis = {
		expected_revision: original.revision,
		expected_relationship_revision: original.relationship_revision
	};
	for (const field of [
		'clinical_status',
		'verification_status',
		'priority',
		'supporting_notes'
	] as const) {
		if (input[field] !== original[field]) Object.assign(payload, { [field]: input[field] });
	}
	if (input.code_uid !== original.code_uid || input.code_version !== original.code_version) {
		payload.code_uid = input.code_uid;
		payload.code_version = input.code_version;
	}
	if (
		input.priority === 'primary' &&
		original.priority !== 'primary' &&
		primary &&
		primary.uid !== original.uid
	)
		payload.replace_primary = {
			diagnosis_uid: primary.uid,
			expected_revision: primary.revision,
			expected_relationship_revision: primary.relationship_revision
		};
	return payload;
}
