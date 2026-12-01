import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));

import ROUTES, { getRoute } from './routes.svelte';
import { PERMISSIONS } from './permissions';
import { getMenuForUser } from './menu-items';

describe('platform access configuration', () => {
	it('guards the grouped dashboard route', () => {
		expect(getRoute('/(protected)')?.requiredPermission).toBe(PERMISSIONS.PLATFORM_READ);
	});

	it('guards direct navigation to tenant details', () => {
		expect(getRoute('/(protected)/tenants/[id]')?.requiredPermission).toBe(
			PERMISSIONS.TENANTS_READ
		);
	});

	it('keeps password reset and verification public', () => {
		expect(ROUTES.RESET_PWD.isProtected).toBe(false);
		expect(ROUTES.VERIFY.isProtected).toBe(false);
	});

	it('hides all privileged navigation without grants', () => {
		expect(getMenuForUser([])).toEqual([]);
	});

	it('shows tenant navigation without requiring a first-role match', () => {
		expect(getMenuForUser([PERMISSIONS.TENANTS_READ]).map((item) => item.url)).toEqual([
			ROUTES.TENANT.path
		]);
	});

	it('requires management access for system settings', () => {
		expect(getMenuForUser([PERMISSIONS.PLATFORM_READ]).map((item) => item.url)).not.toContain(
			ROUTES.SYSTEM_SETTINGS.path
		);
		expect(getMenuForUser([PERMISSIONS.PLATFORM_MANAGE]).map((item) => item.url)).toContain(
			ROUTES.SYSTEM_SETTINGS.path
		);
	});
});

describe('patient navigation', () => {
	it('guards patient requests independently of general platform access', () => {
		expect(getRoute('/(protected)/patients/requests')?.requiredPermission).toBe(
			PERMISSIONS.CORRECTIONS_READ
		);
		expect(getRoute('/(protected)/patients')?.requiredPermission).toBe(PERMISSIONS.PLATFORM_READ);
	});
	it('shows only Requests when the user only has correction-read access', () => {
		const group = getMenuForUser([PERMISSIONS.CORRECTIONS_READ]).find(
			(item) => item.title === 'Patient'
		);
		expect(group?.submenu?.map((item) => item.url)).toEqual([ROUTES.PATIENT_REQUESTS.path]);
	});
	it('does not expose Requests through general platform-read access', () => {
		const group = getMenuForUser([PERMISSIONS.PLATFORM_READ]).find(
			(item) => item.title === 'Patient'
		);
		expect(group?.submenu?.map((item) => item.url)).toEqual([ROUTES.PATIENTS.path]);
	});
	it('groups Patients and Requests for a user with both grants', () => {
		const menu = getMenuForUser([PERMISSIONS.PLATFORM_READ, PERMISSIONS.CORRECTIONS_READ]);
		expect(
			menu.find((item) => item.title === 'Patient')?.submenu?.map((item) => item.title)
		).toEqual(['Patients', 'Requests']);
		expect(menu.some((item) => item.title === 'Patient corrections')).toBe(false);
	});
	it('hides the Patient group when none of its children are accessible', () => {
		expect(
			getMenuForUser([PERMISSIONS.TENANTS_READ]).some((item) => item.title === 'Patient')
		).toBe(false);
	});
});
