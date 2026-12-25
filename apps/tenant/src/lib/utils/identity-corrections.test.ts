import { expect, it } from 'vitest';
import {
	canApplyCorrection,
	correctionActionLabel,
	correctionStatusLabels,
	correctionFieldSummary,
	correctionDate
} from './identity-corrections';
import { PERMISSIONS } from '$lib/configs/permissions';
import type { RootStore } from '$lib/store/index.svelte';
const root = (...grants: string[]) =>
	({
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant' } })).toString('base64url')}.signature`
		},
		PermissionStore: { can: (permission: string) => grants.includes(permission) }
	}) as unknown as RootStore;
it('labels the documented pending state without claiming a review has started', () => {
	expect(correctionStatusLabels.pending).toBe('Pending review');
	expect(Object.keys(correctionStatusLabels)).toEqual([
		'pending',
		'approved',
		'rejected',
		'cancelled'
	]);
});
it('summarises field names without exposing proposed identity or identifier values', () => {
	const summary = correctionFieldSummary({
		first_name: 'Amara',
		nin: '12345678901',
		date_of_birth: '1992-03-15'
	});
	expect(summary).toBe('First name, NIN, Date of birth');
	expect(summary).not.toContain('12345678901');
	expect(summary).not.toContain('Amara');
	expect(summary).not.toContain('1992-03-15');
	expect(correctionFieldSummary(null)).toBe('-');
});
it('uses a hyphen for an undecided or unavailable decision date', () => {
	expect(correctionDate(null)).toBe('-');
	expect(correctionDate('invalid')).toBe('-');
});

it('offers a direct correction only with read, create and apply permission', () => {
	const { PATIENTS_READ, CORRECTIONS_CREATE, CORRECTIONS_APPLY } = PERMISSIONS;
	const full = root(PATIENTS_READ, CORRECTIONS_CREATE, CORRECTIONS_APPLY);
	expect(correctionActionLabel(full)).toBe('Correct identity details');
	expect(canApplyCorrection(root(PATIENTS_READ, CORRECTIONS_APPLY))).toBe(false);
	expect(canApplyCorrection(root(CORRECTIONS_CREATE, CORRECTIONS_APPLY))).toBe(false);
	expect(correctionActionLabel(root(PATIENTS_READ, CORRECTIONS_CREATE))).toBe(
		'Request identity correction'
	);
});
