import { beforeEach, expect, it } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	admissionBed,
	admissionError,
	admissionErrorKind,
	admissionSession,
	canAccessAdmissions,
	canActOnAdmission,
	canChangeAttending,
	canPlacePatient,
	dischargeOutcome
} from './admissions';

let permissions: string[];
const token = (branch: string) =>
	`eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: 'user-a', tenant_uid: 'tenant-a', branch_uid: branch } })).toString('base64url')}.signature`;
const root = (branch = 'branch-a') =>
	({
		AppStore: { currentTenant: { uid: 'tenant-a' } },
		AuthStore: {
			sessionKey: 'session-a',
			accessToken: token(branch),
			user: {
				branch_assignments: [
					{ revoked_at: null, branch: { uid: 'branch-a', name: 'Main', is_active: true } }
				]
			}
		},
		PermissionStore: {
			can: (permission: string) => permissions.includes(permission),
			canAll: (list: string[]) => list.every((permission) => permissions.includes(permission))
		}
	}) as unknown as RootStore;
const scope = { tenantUid: 'tenant-a', branchUid: 'branch-a' };
const item = {
	tenant_uid: 'tenant-a',
	branch_uid: 'branch-a',
	status: 'admitted',
	allowed_actions: ['discharge']
} as unknown as AdmissionItem;
const refusal = (status: number, code?: string) =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, message: 'Server text', status } }
	});

beforeEach(() => {
	permissions = [
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.ADMISSIONS_CREATE,
		PERMISSIONS.DISCHARGE_CREATE
	];
});

it('needs the matching permission, tenant and branch for each operation', () => {
	expect(canAccessAdmissions(root(), scope)).toBe(true);
	expect(canAccessAdmissions(root(), scope, 'admit')).toBe(true);
	expect(canAccessAdmissions(root('branch-b'), scope)).toBe(false);
	expect(canAccessAdmissions(root(), { ...scope, tenantUid: 'tenant-b' })).toBe(false);
	permissions = [PERMISSIONS.ADMISSIONS_READ];
	expect(canAccessAdmissions(root(), scope)).toBe(true);
	expect(canAccessAdmissions(root(), scope, 'admit')).toBe(false);
	expect(canAccessAdmissions(root(), scope, 'discharge')).toBe(false);
});
it('offers a new attending doctor only on a current stay, with both permissions', () => {
	const allowed = (over: Partial<AdmissionItem> = {}) =>
		canChangeAttending(root(), scope, { ...item, ...over });
	const all = [
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.ADMISSIONS_UPDATE,
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.ENCOUNTERS_UPDATE
	];
	permissions = all;
	expect(allowed()).toBe(true);
	expect(allowed({ status: 'discharged' })).toBe(false);
	expect(allowed({ branch_uid: 'branch-b' })).toBe(false);
	for (const blocked of all) {
		permissions = all.filter((permission) => permission !== blocked);
		expect(allowed()).toBe(false);
	}
});
it('offers discharge only when the permission and the server both allow it', () => {
	expect(canActOnAdmission(root(), scope, item, 'discharge')).toBe(true);
	expect(
		canActOnAdmission(root(), scope, { ...item, allowed_actions: ['assign_bed'] }, 'discharge')
	).toBe(false);
	expect(canActOnAdmission(root(), scope, { ...item, status: 'discharged' }, 'discharge')).toBe(
		false
	);
	permissions = [PERMISSIONS.ADMISSIONS_READ];
	expect(canActOnAdmission(root(), scope, item, 'discharge')).toBe(false);
});
it('reads another branch only with branches.manage', () => {
	const other = { ...scope, branchUid: 'branch-b' };
	expect(canAccessAdmissions(root(), other)).toBe(false);
	permissions = [...permissions, PERMISSIONS.BRANCHES_MANAGE];
	expect(canAccessAdmissions(root(), other)).toBe(true);
});
it.each([
	PERMISSIONS.BEDS_MANAGE,
	PERMISSIONS.ADMISSIONS_READ,
	PERMISSIONS.WARDS_READ,
	PERMISSIONS.BEDS_READ
])('does not offer a bed when %s is blocked', (blocked) => {
	const waiting = { ...item, current_bed: null, allowed_actions: ['assign_bed'] };
	permissions = [
		PERMISSIONS.BEDS_MANAGE,
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.WARDS_READ,
		PERMISSIONS.BEDS_READ
	];
	expect(canPlacePatient(root(), scope, waiting)).toBe(true);
	expect(canPlacePatient(root(), scope, { ...waiting, allowed_actions: ['discharge'] })).toBe(
		false
	);
	permissions = permissions.filter((permission) => permission !== blocked);
	expect(canPlacePatient(root(), scope, waiting)).toBe(false);
});
it('starts a new session key when a permission changes', () => {
	const before = admissionSession(root());
	permissions = [...permissions, PERMISSIONS.BEDS_MANAGE];
	expect(admissionSession(root())).not.toBe(before);
});
it.each([
	[refusal(409, 'ENCOUNTER_HAS_NOTE_DRAFTS'), 'editable'],
	[refusal(409, 'BED_OCCUPIED'), 'editable'],
	[refusal(409, 'BED_ASSIGNMENT_CHANGED'), 'editable'],
	[refusal(409, 'ADMISSION_NOT_ACTIVE'), 'stale'],
	[refusal(409, 'CONFLICT'), 'stale'],
	[refusal(409, 'ENCOUNTER_HAS_ACTIVE_SESSIONS'), 'editable'],
	[refusal(409, 'RESOURCE_EXISTS'), 'editable'],
	[refusal(422), 'editable'],
	[refusal(409, 'IDEMPOTENCY_KEY_REUSED'), 'stale'],
	[refusal(403), 'stale'],
	[refusal(500), 'uncertain'],
	[refusal(429), 'uncertain'],
	[new AxiosError('Network Error'), 'uncertain']
] as const)('sorts %s as %s', (error, kind) => {
	expect(admissionErrorKind(error)).toBe(kind);
});
it('explains known refusals and falls back to the server message', () => {
	expect(admissionError(refusal(409, 'BED_OCCUPIED'))).toContain('That bed was just taken');
	expect(admissionError(refusal(400, 'NEW_CODE'))).toBe('Server text');
});
it('shows codes this app does not know yet as plain words', () => {
	expect(dischargeOutcome('moved_to_hospice')).toBe('Moved to hospice');
	expect(dischargeOutcome('home')).toBe('Home');
	expect(admissionBed({ ...item, current_bed: null })).toBe('');
});
