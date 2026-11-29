import { decodeJwt } from 'jose';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { appointmentBranch } from './appointment-booking';
type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
export const encounterBranch = appointmentBranch;
export const encounterStatuses: Record<EncounterStatus, string> = {
	in_progress: 'In progress',
	discharged: 'Discharged',
	completed: 'Completed',
	cancelled: 'Cancelled',
	discontinued: 'Discontinued',
	entered_in_error: 'Entered in error'
};
export const encounterActionLabels: Record<EncounterAction, string> = {
	assign_practitioner: 'Assign practitioner',
	complete: 'Complete encounter',
	discontinue: 'Discontinue encounter'
};
export function canReadEncounters(root: Context, branch: string) {
	return (
		!!branch &&
		encounterBranch(root)?.branch_uid === branch &&
		root.PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ)
	);
}
export function encounterViewer(root: Context) {
	try {
		return JSON.stringify([
			decodeJwt<{ user: { uid: string } }>(root.AuthStore.accessToken).user.uid,
			...[
				PERMISSIONS.ENCOUNTERS_READ,
				PERMISSIONS.ENCOUNTERS_UPDATE,
				PERMISSIONS.ENCOUNTERS_CLOSE,
				PERMISSIONS.ENCOUNTERS_CREATE
			].map((p) => root.PermissionStore.can(p))
		]);
	} catch {
		return '';
	}
}
export function canPerformEncounter(
	root: Context,
	branch: string,
	item: EncounterItem,
	action: EncounterAction
) {
	return (
		canReadEncounters(root, branch) &&
		item.branch_uid === branch &&
		item.tenant_uid === root.AppStore.currentTenant.uid &&
		(item.allowed_actions ?? []).includes(action) &&
		root.PermissionStore.can(
			action === 'assign_practitioner'
				? PERMISSIONS.ENCOUNTERS_UPDATE
				: PERMISSIONS.ENCOUNTERS_CLOSE
		)
	);
}
export function encounterDate(value: string | null, timezone: string) {
	if (!value) return 'Not recorded';
	try {
		return new Intl.DateTimeFormat('en-GB', {
			timeZone: timezone,
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(value));
	} catch {
		return 'Branch timezone unavailable';
	}
}

export function encounterDayBounds(
	from: import('@internationalized/date').CalendarDate | undefined,
	to: import('@internationalized/date').CalendarDate | undefined,
	timezone: string
) {
	try {
		const next = to?.add({ days: 1 }).toDate(timezone).getTime();
		return {
			started_from: from?.toDate(timezone).toISOString(),
			started_to:
				next === undefined
					? undefined
					: new Date(next - 1000).toISOString().replace(/\.\d{3}Z$/, '.999999Z')
		};
	} catch {
		return { started_from: undefined, started_to: undefined };
	}
}
