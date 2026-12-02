import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { canReadEncounters } from './encounter-workspace';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;

export function vitalsSession(root: Context) {
	const session = root.AuthStore.sessionKey;
	return session
		? JSON.stringify([
				session,
				...[PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.VITALS_READ, PERMISSIONS.VITALS_CREATE].map(
					(p) => root.PermissionStore.can(p)
				)
			])
		: '';
}

export function canAccessVitals(root: Context, scope: VitalsScope, operation: 'read' | 'create') {
	return Boolean(
		vitalsSession(root) &&
		scope.tenantUid &&
		scope.encounterUid &&
		scope.patientUid &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		canReadEncounters(root, scope.branchUid) &&
		root.PermissionStore.can(
			operation === 'read' ? PERMISSIONS.VITALS_READ : PERMISSIONS.VITALS_CREATE
		)
	);
}

export function sameVitalsScope(a: VitalsScope, b: VitalsScope) {
	return (
		a.tenantUid === b.tenantUid &&
		a.branchUid === b.branchUid &&
		a.encounterUid === b.encounterUid &&
		a.patientUid === b.patientUid
	);
}

export function matchesVitals(item: VitalsItem, scope: VitalsScope) {
	return Boolean(
		item &&
		item.uid &&
		item.tenant_uid === scope.tenantUid &&
		item.branch_uid === scope.branchUid &&
		item.encounter_uid === scope.encounterUid &&
		item.patient_uid === scope.patientUid
	);
}
