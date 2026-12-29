import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters, encounterBranch } from './encounter-workspace';
import { bedName } from './beds';
import { snakeCaseToSentenceCase } from './strings';
import { parseError } from './errorHandler';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const grants = {
	read: PERMISSIONS.ADMISSIONS_READ,
	admit: PERMISSIONS.ADMISSIONS_CREATE,
	discharge: PERMISSIONS.DISCHARGE_CREATE,
	attending: PERMISSIONS.ADMISSIONS_UPDATE,
	bed: PERMISSIONS.BEDS_MANAGE,
	release: PERMISSIONS.BEDS_MANAGE,
	ready: PERMISSIONS.BEDS_UPDATE
};
export type AdmissionOperation = keyof typeof grants;
const actionOperations: Record<AdmissionAction, AdmissionOperation> = {
	assign_bed: 'bed',
	transfer_bed: 'bed',
	release_bed: 'release',
	discharge: 'discharge'
};
const sessionGrants = [
	...Object.values(grants),
	PERMISSIONS.BRANCHES_MANAGE,
	PERMISSIONS.WARDS_READ,
	PERMISSIONS.BEDS_READ,
	PERMISSIONS.ENCOUNTERS_READ,
	PERMISSIONS.ENCOUNTERS_UPDATE,
	PERMISSIONS.ENCOUNTERS_CLOSE
];

export const admissionSources: Record<AdmissionSource, string> = {
	outpatient: 'Outpatient visit',
	emergency: 'Emergency visit',
	direct: 'Direct admission',
	referral: 'Referral',
	transfer_in: 'Transfer from another hospital'
};
export const dischargeOutcomes: Record<DischargeOutcome, string> = {
	home: 'Home',
	transferred_out: 'Transferred to another hospital',
	referred: 'Referred',
	against_medical_advice: 'Against medical advice',
	absconded: 'Absconded',
	deceased: 'Deceased'
};
export const admissionStatuses: Record<AdmissionStatus, string> = {
	admitted: 'Current',
	discharged: 'Discharged'
};

export function admissionSession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				...sessionGrants.map((permission) => root.PermissionStore.can(permission))
			])
		: '';
}

export function canAccessAdmissions(
	root: Context,
	scope: AdmissionScope,
	operation: AdmissionOperation = 'read'
) {
	return Boolean(
		admissionSession(root) &&
		scope.tenantUid &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		scope.branchUid &&
		(encounterBranch(root)?.branch_uid === scope.branchUid ||
			root.PermissionStore.can(PERMISSIONS.BRANCHES_MANAGE)) &&
		root.PermissionStore.can(grants[operation])
	);
}

export function matchesAdmission(item: AdmissionItem, scope: AdmissionScope) {
	return item.tenant_uid === scope.tenantUid && item.branch_uid === scope.branchUid;
}

export function canActOnAdmission(
	root: Context,
	scope: AdmissionScope,
	item: AdmissionItem,
	action: AdmissionAction
) {
	return (
		canAccessAdmissions(root, scope) &&
		canAccessAdmissions(root, scope, actionOperations[action]) &&
		matchesAdmission(item, scope) &&
		item.status === 'admitted' &&
		item.allowed_actions.includes(action)
	);
}

export function canChooseAttending(root: Context, scope: AdmissionScope) {
	return (
		canReadEncounters(root, scope.branchUid) &&
		root.PermissionStore.can(PERMISSIONS.ENCOUNTERS_UPDATE)
	);
}

export function canChangeAttending(root: Context, scope: AdmissionScope, item: AdmissionItem) {
	return (
		canAccessAdmissions(root, scope) &&
		canAccessAdmissions(root, scope, 'attending') &&
		canChooseAttending(root, scope) &&
		matchesAdmission(item, scope) &&
		item.status === 'admitted'
	);
}

export function canChooseBed(root: Context) {
	return root.PermissionStore.canAll([PERMISSIONS.BEDS_MANAGE, PERMISSIONS.BEDS_READ]);
}

export function admissionPatient(item: AdmissionItem) {
	return item.patient?.display_name ?? 'Patient details unavailable';
}

export function admissionBed(item: AdmissionItem) {
	return item.current_bed
		? `${item.current_bed.ward_name} · ${bedName(item.current_bed.bed_label)}`
		: '';
}

export function canPlacePatient(root: Context, scope: AdmissionScope, item: AdmissionItem) {
	return (
		canActOnAdmission(root, scope, item, item.current_bed ? 'transfer_bed' : 'assign_bed') &&
		root.PermissionStore.canAll([PERMISSIONS.WARDS_READ, PERMISSIONS.BEDS_READ])
	);
}

export function admissionAttending(item: AdmissionItem) {
	return (
		item.attending?.display_name ?? (item.attending_uid ? 'Doctor unavailable' : 'Not assigned')
	);
}

export function dischargeOutcome(code: string | null) {
	return code
		? (dischargeOutcomes[code as DischargeOutcome] ?? snakeCaseToSentenceCase(code))
		: 'Outcome not recorded';
}

const refusals: Record<string, string> = {
	RESOURCE_EXISTS:
		'Nothing was saved. This patient already has an open visit or a hospital stay in this branch. Close the visit first, or ask a doctor to admit the patient.',
	SOURCE_ENCOUNTER_NOT_IN_PROGRESS:
		'Nothing was saved. The visit is no longer open. The details below are up to date. Check them, then try again.',
	BED_UNAVAILABLE:
		'Nothing was saved. That bed cannot be used now. The bed list is up to date. Choose another bed, or admit without one.',
	BED_OCCUPIED:
		'Nothing was saved. That bed was just taken. The bed list is up to date. Choose another bed, or admit without one.',
	BED_GENDER_POLICY:
		'Nothing was saved. The ward’s gender rule does not match this patient, so the bed was removed from this form. Admit the patient without a bed, then assign the bed with a reason.',
	BED_ASSIGNMENT_CHANGED: 'Nothing was saved. The patient’s bed changed.',
	ENCOUNTER_HAS_NOTE_DRAFTS: 'Nothing was saved. A note draft must be finished first.',
	ENCOUNTER_HAS_ACTIVE_SESSIONS: 'Nothing was saved. A care session is still open.',
	ATTENDING_CHANGED: 'Nothing was saved. Someone else changed the attending doctor.',
	ADMISSION_NOT_ACTIVE: 'This hospital stay has already ended.',
	IDEMPOTENCY_KEY_REUSED:
		'This request was already used with other details. Check the admissions list before you try again.'
};
const editable = new Set([
	'RESOURCE_EXISTS',
	'SOURCE_ENCOUNTER_NOT_IN_PROGRESS',
	'BED_UNAVAILABLE',
	'BED_OCCUPIED',
	'BED_GENDER_POLICY',
	'BED_ASSIGNMENT_CHANGED',
	'ENCOUNTER_HAS_NOTE_DRAFTS',
	'ENCOUNTER_HAS_ACTIVE_SESSIONS'
]);

export function admissionErrorCode(error: unknown): string {
	return (isAxiosError(error) && error.response?.data?.code) || '';
}

export function admissionError(error: unknown) {
	return refusals[admissionErrorCode(error)] ?? parseError(error);
}

export function admissionErrorKind(error: unknown): 'uncertain' | 'editable' | 'stale' {
	const code = admissionErrorCode(error);
	if (editable.has(code)) return 'editable';
	const status = isAxiosError(error) ? error.response?.status : undefined;
	if (!status || status < 400 || status >= 500 || [408, 429].includes(status)) return 'uncertain';
	return [403, 404, 409].includes(status) ? 'stale' : 'editable';
}
