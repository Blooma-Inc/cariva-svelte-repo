import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { isTimezone } from '$lib/validators/branch-hours';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const required = [
	PERMISSIONS.PATIENTS_READ,
	PERMISSIONS.ENCOUNTERS_READ,
	PERMISSIONS.VITALS_READ,
	PERMISSIONS.VITALS_READ_TENANT_HISTORY
];

export function patientVitalsSession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				...required.map((p) => root.PermissionStore.can(p))
			])
		: '';
}

export function canReadPatientVitals(root: Context) {
	return Boolean(
		root.AuthStore.sessionKey &&
		root.AppStore.currentTenant.uid &&
		required.every((p) => root.PermissionStore.can(p))
	);
}

export function matchesPatientVitals(
	item: PatientVitalsItem,
	scope: PatientVitalsScope,
	branchUid?: string
) {
	return Boolean(
		item?.uid &&
		item.encounter_uid &&
		item.branch_uid &&
		item.tenant_uid === scope.tenantUid &&
		item.patient_uid === scope.patientUid &&
		item.patient_tenant_link_uid === scope.linkUid &&
		item.branch?.uid === item.branch_uid &&
		(!branchUid || item.branch_uid === branchUid)
	);
}

export function patientVitalsTimezone(item: PatientVitalsItem) {
	return item.branch.timezone && isTimezone(item.branch.timezone) ? item.branch.timezone : 'UTC';
}
