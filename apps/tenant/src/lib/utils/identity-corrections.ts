import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { patientSession } from './patient-registration';
export function correctionSession(root: RootStore) {
	return root.PermissionStore.can(PERMISSIONS.PATIENTS_READ) ? patientSession(root) : '';
}

export function canReadCorrections(root: RootStore) {
	return !!correctionSession(root) && root.PermissionStore.can(PERMISSIONS.CORRECTIONS_READ);
}
export function canCreateCorrection(root: RootStore) {
	return !!correctionSession(root) && root.PermissionStore.can(PERMISSIONS.CORRECTIONS_CREATE);
}
export function canApplyCorrection(root: RootStore) {
	return canCreateCorrection(root) && root.PermissionStore.can(PERMISSIONS.CORRECTIONS_APPLY);
}
export function correctionActionLabel(root: RootStore) {
	return canApplyCorrection(root) ? 'Correct identity details' : 'Request identity correction';
}
export function canDecideCorrection(
	root: RootStore,
	value: IdentityCorrection,
	action: CorrectionAction
) {
	return (
		canReadCorrections(root) &&
		value.status === 'pending' &&
		value.proposal_hash?.length === 64 &&
		Number.isInteger(value.revision) &&
		value.revision >= 1 &&
		(value.allowed_actions ?? []).includes(action) &&
		action === 'cancel' &&
		root.PermissionStore.can(PERMISSIONS.CORRECTIONS_CANCEL)
	);
}
export function sameCorrection(a: IdentityCorrection, b: IdentityCorrection) {
	return (
		a.uid === b.uid &&
		a.patient_uid === b.patient_uid &&
		a.revision === b.revision &&
		a.proposal_hash === b.proposal_hash &&
		a.current_identity_revision === b.current_identity_revision &&
		a.status === b.status &&
		JSON.stringify([...(a.demographic_candidate_uids ?? [])].sort()) ===
			JSON.stringify([...(b.demographic_candidate_uids ?? [])].sort())
	);
}
export function identityText(value: unknown) {
	return value === null || value === undefined || value === '' ? '-' : String(value);
}

export const correctionStatusLabels = {
	pending: 'Pending review',
	approved: 'Approved',
	rejected: 'Rejected',
	cancelled: 'Cancelled'
} as const;
export const correctionStatusVariants = {
	pending: 'warning',
	approved: 'default',
	rejected: 'destructive',
	cancelled: 'secondary'
} as const;
export function correctionFieldSummary(changes: IdentityCorrection['changes']) {
	return (
		Object.keys(changes ?? {})
			.map((key) =>
				key === 'nin'
					? 'NIN'
					: key.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase())
			)
			.join(', ') || '-'
	);
}
export function correctionDate(value: string | null) {
	if (!value || Number.isNaN(Date.parse(value))) return '-';
	return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
		new Date(value)
	);
}
