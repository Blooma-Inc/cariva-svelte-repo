import { expect, it, vi } from 'vitest';
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
import { getRoute } from './routes.svelte';
import { getMenuForUser, menuCommon } from './menu-items';
import { PERMISSIONS, roundPermissions } from './permissions';

const everything = Object.values(PERMISSIONS);
it('puts Dashboard first and gives every menu item its own icon', () => {
	const menu = getMenuForUser(everything);
	expect(menu[0].title).toBe('Dashboard');
	expect(new Set(menu.map((item) => item.icon)).size).toBe(menu.length);
});
it('hides the pages that are not built yet', () => {
	const titles = [...getMenuForUser(everything), ...menuCommon].map((item) => item.title);
	for (const title of ['Audit Logs', 'Notifications', 'Settings'])
		expect(titles).not.toContain(title);
	expect(titles).toContain('Profile');
});
it.each([
	['/(protected)/laboratory', PERMISSIONS.LABORATORY_READ],
	['/(protected)/investigations', PERMISSIONS.INVESTIGATIONS_READ],
	['/(protected)/admissions', PERMISSIONS.ADMISSIONS_READ],
	['/(protected)/medication-round', PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ]
])('guards %s by permission in the shared layout', (path, permission) => {
	expect(getRoute(path)?.requiredPermission).toBe(permission);
});
it.each([PERMISSIONS.LABORATORY_READ, PERMISSIONS.INVESTIGATIONS_READ, PERMISSIONS.PATIENTS_READ])(
	'hides Laboratory when %s is blocked',
	(blocked) => {
		const menu = getMenuForUser(everything.filter((permission) => permission !== blocked));
		expect(menu.map((item) => item.title)).not.toContain('Laboratory');
	}
);
it('shows Admissions only with admissions.read', () => {
	const titles = (permissions: string[]) => getMenuForUser(permissions).map((item) => item.title);
	expect(titles(everything)).toContain('Admissions');
	expect(titles(everything.filter((item) => item !== PERMISSIONS.ADMISSIONS_READ))).not.toContain(
		'Admissions'
	);
});
it.each(roundPermissions)('hides Medication round without %s', (blocked) => {
	const titles = (permissions: string[]) => getMenuForUser(permissions).map((item) => item.title);
	expect(titles(everything)).toContain('Medication round');
	expect(titles(everything.filter((item) => item !== blocked))).not.toContain('Medication round');
});
