import { expect, it, vi } from 'vitest';
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
import ROUTES, { getRoute } from './routes.svelte';
import { getMenuForUser } from './menu-items';
import { PERMISSIONS } from './permissions';

it('requires correction-read access on the requests route', () => {
	expect(getRoute('/(protected)/patients/requests')?.requiredPermission).toBe(
		PERMISSIONS.CORRECTIONS_READ
	);
});
it('shows tenant Requests only when both read permissions are granted', () => {
	const patients = (grants: string[]) =>
		getMenuForUser(grants).find((item) => item.title === 'Patients');
	expect(patients([])).toBeUndefined();
	expect(patients([PERMISSIONS.CORRECTIONS_READ])).toBeUndefined();
	expect(
		patients([PERMISSIONS.PATIENTS_READ, PERMISSIONS.CORRECTIONS_CREATE])?.submenu?.map(
			(item) => item.url
		)
	).toEqual([ROUTES.PATIENTS.resolve()]);
	expect(
		patients([PERMISSIONS.PATIENTS_READ, PERMISSIONS.CORRECTIONS_READ])?.submenu?.map(
			(item) => item.url
		)
	).toEqual([ROUTES.PATIENTS.resolve(), ROUTES.PATIENT_REQUESTS.resolve()]);
});
