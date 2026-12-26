import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters, encounterDate, encounterViewer } from './encounter-workspace';
import { sameNoteScope, noteActor } from './clinical-notes';
import { snakeCaseToSentenceCase } from './strings';
import { parseError } from './errorHandler';
type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const grants = {
	read: PERMISSIONS.PRESCRIPTIONS_READ,
	create: PERMISSIONS.PRESCRIPTIONS_CREATE,
	cancel: PERMISSIONS.PRESCRIPTIONS_CANCEL,
	stop: PERMISSIONS.PRESCRIPTIONS_STOP,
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
	action: PrescriptionAction
) {
	return (
		canAccessPrescriptions(root, scope, action) &&
		matchesPrescription(item, scope) &&
		item.status === 'prescribed' &&
		item.allowed_actions.includes(action)
	);
}
export const prescriptionActions: Record<
	PrescriptionAction,
	{ label: string; when: string; detail: string; reason: string; confirm?: string }
> = {
	stop: {
		label: 'Stop prescription',
		when: 'The patient has started it and should not continue.',
		detail:
			'No more doses will be due once this is saved. It does not prove that the patient stopped taking it.',
		reason: 'Reason for stopping',
		confirm: 'I confirm that this medication should stop now.'
	},
	cancel: {
		label: 'Cancel prescription',
		when: 'No dose was given.',
		detail: 'If a dose was given, or you are not sure, stop the prescription instead.',
		reason: 'Reason for cancellation',
		confirm: 'I confirm that no administrations of this prescription have occurred.'
	},
	entered_in_error: {
		label: 'Mark entered in error',
		when: 'The order was a mistake.',
		detail: 'This marks the order as invalid. Any doses already recorded stay visible.',
		reason: 'Reason for correction'
	}
};
export function prescriptionLabel(code: string) {
	return snakeCaseToSentenceCase(code.replaceAll('-', '_'));
}
export function medicationSource(item: PrescriptionCatalogueItem) {
	return item.system === 'urn:cariva:medication-product' ? 'Local product' : 'RxNorm';
}
export function prescriptionCourse(item: PrescriptionItem, timezone: string) {
	if (item.schedule?.kind === 'once') return 'One dose';
	const unit = item.duration_unit === 'wk' ? 'week' : 'day';
	const length =
		item.duration_value === null
			? 'Until stopped'
			: `${item.duration_value} ${unit}${item.duration_value === 1 ? '' : 's'}`;
	return item.ends_at && item.status === 'prescribed'
		? `${length} · ends ${encounterDate(item.ends_at, item.schedule_timezone ?? timezone)}`
		: length;
}
export function medicationName(item: PrescriptionCatalogueItem) {
	if (!item.matched_alias) return item.display;
	const generic = item.ingredients.length === 1 ? item.ingredients[0].display : '';
	return generic && item.display.toLowerCase().startsWith(`${generic.toLowerCase()} `)
		? `${item.matched_alias} (${generic.toLowerCase()})${item.display.slice(generic.length)}`
		: `${item.matched_alias} (${item.display})`;
}
export const doseGivenCode = 'PRESCRIPTION_HAS_ADMINISTRATIONS';
const refusals: Record<string, string> = {
	[doseGivenCode]: 'A dose has already been given, so this prescription was not cancelled.',
	INVALID_MEDICATION_REGIMEN:
		'The dose, route or schedule was not accepted for this medication. Go back, check them and save again.',
	BRANCH_TIMEZONE_REQUIRED:
		'This branch has no valid time zone, so dose times cannot be worked out. Ask an administrator to set the branch time zone, then save again.'
};
export function prescriptionErrorCode(error: unknown): string {
	return (isAxiosError(error) && error.response?.data?.code) || '';
}
export function prescriptionError(error: unknown) {
	return refusals[prescriptionErrorCode(error)] ?? parseError(error);
}
