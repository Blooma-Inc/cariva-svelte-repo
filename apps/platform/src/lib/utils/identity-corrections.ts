import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { decodeJwt } from 'jose';
export function correctionSession(root: RootStore) {
	try {
		const { user } = decodeJwt<{ user: { uid: string; scope: string; tenant_uid?: string } }>(
			root.AuthStore.accessToken
		);
		return user.uid && user.scope === 'platform' && !user.tenant_uid
			? JSON.stringify([user.uid, user.scope])
			: '';
	} catch {
		return '';
	}
}

export function canReadCorrections(root: RootStore) {
	return !!correctionSession(root) && root.PermissionStore.can(PERMISSIONS.CORRECTIONS_READ);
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
		action !== 'cancel' &&
		root.PermissionStore.can(PERMISSIONS.CORRECTIONS_REVIEW) &&
		(action !== 'approve' || !value.stale)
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
