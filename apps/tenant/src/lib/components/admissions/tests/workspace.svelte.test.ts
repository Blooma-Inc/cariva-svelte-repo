import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
import Page from '$routes/(protected)/admissions/+page.svelte';
import Harness from './harness.svelte';
import { access, admission, ids, list, refusal, stores, uid } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({ stores: (await import('./fixtures')).stores }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const waiting = admission({
	uid: uid(21),
	patient: { uid: uid(22), display_name: 'Ngozi Eze', patient_no: 'CAR/SRH/0498' },
	current_bed: null,
	attending: null,
	attending_uid: null
});
let client: QueryClient;
let rows: AdmissionItem[];
const calls = () =>
	vi
		.mocked(server.get)
		.mock.calls.filter(([path]) => path === `/admissions/branch/${ids.branch}`)
		.map(([, config]) => config?.params as AdmissionQueryParams);
const open = () => render(Harness, { client, Content: Page });
beforeEach(async () => {
	await page.viewport(1440, 900);
	client = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: Infinity, queryFn: () => list([]).data } }
	});
	rows = [waiting, admission()];
	access.assigned = true;
	access.permissions = new Set([
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.DISCHARGE_CREATE
	]);
	vi.clearAllMocks();
	vi.mocked(server.get).mockImplementation(async (_path, config) => {
		const params = config?.params as AdmissionQueryParams;
		return list(
			rows.filter(
				(item) =>
					(!params.status || item.status === params.status) &&
					(params.has_bed === undefined || !!item.current_bed === params.has_bed)
			)
		);
	});
});
afterEach(() => client.clear());

it('lists current inpatients with their bed, doctor and branch time', async () => {
	open();
	await expect
		.element(page.getByText('Surulere branch has 2 current inpatients, 1 waiting for a bed'))
		.toBeVisible();
	const row = page.getByRole('row', { name: /Musa Garba/ });
	await expect.element(row).toHaveTextContent('Male ward · Bed 4');
	await expect.element(row).toHaveTextContent('Amina Bello');
	await expect.element(row).toHaveTextContent('26 Dec 2026, 11:20');
	await expect
		.element(page.getByRole('row', { name: /Ngozi Eze/ }))
		.toHaveTextContent('Waiting for a bed');
	expect(calls()[0]).toMatchObject({ status: 'admitted', limit: 10, offset: 0 });
});
it('opens the stay and the discharge form from a row', async () => {
	open();
	await page.getByRole('button', { name: 'Open stay for Musa Garba' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ name: 'ENCOUNTER_DETAILS_MODAL', encounter_uid: ids.stay })
	);
	await page.getByRole('button', { name: 'More actions for Musa Garba' }).click();
	await page.getByRole('menuitem', { name: 'Discharge patient' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({
			name: 'DISCHARGE_MODAL',
			context: expect.objectContaining({ item: expect.objectContaining({ uid: uid(20) }) })
		})
	);
});
it('opens the attending doctor form only with the permission', async () => {
	access.permissions.add(PERMISSIONS.ADMISSIONS_UPDATE).add(PERMISSIONS.ENCOUNTERS_UPDATE);
	const first = open();
	await page.getByRole('button', { name: 'More actions for Musa Garba' }).click();
	await page.getByRole('menuitem', { name: 'Change attending doctor' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ name: 'ATTENDING_MODAL', open: true })
	);
	first.unmount();
	access.permissions.delete(PERMISSIONS.ADMISSIONS_UPDATE);
	open();
	await page.getByRole('button', { name: 'More actions for Musa Garba' }).click();
	await expect.element(page.getByRole('menuitem', { name: 'Discharge patient' })).toBeVisible();
	expect(page.getByRole('menuitem', { name: 'Change attending doctor' }).query()).toBeNull();
});
it('offers Assign bed only for waiting patients and only to staff who can manage beds', async () => {
	rows = [{ ...waiting, allowed_actions: ['assign_bed'] }, admission()];
	const first = open();
	await expect.element(page.getByText('Ngozi Eze')).toBeVisible();
	await expect.element(page.getByRole('button', { name: /Assign bed/ })).not.toBeInTheDocument();
	first.unmount();
	client.clear();
	for (const permission of [PERMISSIONS.BEDS_MANAGE, PERMISSIONS.BEDS_READ, PERMISSIONS.WARDS_READ])
		access.permissions.add(permission);
	open();
	await expect
		.element(page.getByRole('button', { name: 'Assign bed for Musa Garba' }))
		.not.toBeInTheDocument();
	await page.getByRole('button', { name: 'Assign bed for Ngozi Eze' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({
			name: 'BED_MODAL',
			context: expect.objectContaining({ mode: 'place' })
		})
	);
});
it('hides actions that a permission or the server blocks', async () => {
	access.permissions.delete(PERMISSIONS.DISCHARGE_CREATE);
	access.permissions.delete(PERMISSIONS.ENCOUNTERS_READ);
	access.permissions.delete(PERMISSIONS.PATIENTS_READ);
	const first = open();
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
	await expect.element(page.getByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
	await expect.element(page.getByRole('button', { name: /Open stay/ })).not.toBeInTheDocument();
	await expect.element(page.getByRole('link', { name: 'Musa Garba' })).not.toBeInTheDocument();
	await expect.element(page.getByRole('button', { name: 'Ward' })).not.toBeInTheDocument();
	first.unmount();
	client.clear();
	access.permissions.add(PERMISSIONS.DISCHARGE_CREATE);
	rows = [admission({ allowed_actions: [] })];
	open();
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
	await expect.element(page.getByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
});
it('filters by bed, then clears back to current inpatients', async () => {
	open();
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
	await page.getByRole('button', { name: 'Bed', exact: true }).click();
	await page.getByRole('radio', { name: 'Waiting for a bed' }).click();
	await expect.element(page.getByText('Musa Garba')).not.toBeInTheDocument();
	expect(calls().at(-1)).toMatchObject({ status: 'admitted', has_bed: false });
	await page.getByRole('button', { name: 'Clear filters' }).click();
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
});
it('shows the outcome of discharged stays and says when nothing matches', async () => {
	rows = [
		admission({
			status: 'discharged',
			discharge_disposition: 'home',
			discharged_at: '2026-12-27T09:00:00Z',
			current_bed: null,
			allowed_actions: []
		})
	];
	open();
	await expect.element(page.getByText('No current inpatients')).toBeVisible();
	await page.getByRole('button', { name: /^Status/ }).click();
	await page.getByRole('radio', { name: 'Discharged' }).click();
	await expect.element(page.getByText('27 Dec 2026, 10:00 · Home')).toBeVisible();
	rows = [];
	await page.getByRole('searchbox', { name: 'Search admissions' }).fill('Nobody');
	await expect.element(page.getByText('No matching admissions')).toBeVisible();
});
it('never shows a failed load as an empty list', async () => {
	vi.mocked(server.get).mockRejectedValue(refusal(500, '', 'Server unavailable'));
	open();
	await expect.element(page.getByText('Couldn’t load admissions')).toBeVisible();
	await expect
		.element(page.getByText('Server unavailable. This does not mean there are no inpatients.'))
		.toBeVisible();
	await expect.element(page.getByText('No current inpatients')).not.toBeInTheDocument();
	vi.mocked(server.get).mockResolvedValue(list([admission()]));
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
});
it('uses cards on a phone, with a matching loading state', async () => {
	await page.viewport(390, 844);
	let finish = () => {};
	const gate = new Promise<void>((resolve) => (finish = resolve));
	vi.mocked(server.get).mockImplementation(async () => {
		await gate;
		return list([admission()]);
	});
	open();
	await expect.element(page.getByRole('status', { name: 'Loading admissions' })).toBeVisible();
	finish();
	const cards = page.getByRole('list', { name: 'Admissions' });
	await expect.element(cards).toHaveTextContent('Male ward · Bed 4');
	await expect.element(page.getByRole('table')).not.toBeInTheDocument();
	expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
});
it('asks for nothing without the permission or without a branch', async () => {
	access.permissions.delete(PERMISSIONS.ADMISSIONS_READ);
	const first = open();
	await expect
		.element(page.getByText("You don't have permission to view admissions."))
		.toBeVisible();
	first.unmount();
	access.permissions.add(PERMISSIONS.ADMISSIONS_READ);
	access.assigned = false;
	open();
	await expect.element(page.getByText('No branch assigned')).toBeVisible();
	expect(server.get).not.toHaveBeenCalled();
});
