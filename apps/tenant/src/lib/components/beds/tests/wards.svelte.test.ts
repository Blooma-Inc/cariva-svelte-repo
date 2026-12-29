import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
import Harness from '$lib/components/admissions/tests/harness.svelte';
import { access, list, refusal, stores } from '$lib/components/admissions/tests/fixtures';
import { bed, createClient, occupied, overview } from './fixtures';
import WardsPage from './wards-page.svelte';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({
	stores: (await import('$lib/components/admissions/tests/fixtures')).stores
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const beds = [
	bed(1),
	bed(2, occupied),
	bed(3, { status: 'cleaning', is_available: false }),
	bed(4, { status: 'maintenance', is_available: false }),
	bed(5, { is_active: false, is_available: false })
];
let client: QueryClient;
let wards: FacilityOverview;
const open = () => render(Harness, { client, Content: WardsPage });
const tiles = page.getByRole('list', { name: 'Beds in Male ward' });
beforeEach(async () => {
	await page.viewport(1440, 900);
	client = createClient();
	wards = overview();
	access.assigned = true;
	access.permissions = new Set([
		PERMISSIONS.WARDS_READ,
		PERMISSIONS.BEDS_READ,
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.BEDS_MANAGE
	]);
	vi.clearAllMocks();
	vi.mocked(server.get).mockImplementation(async (path) =>
		path.endsWith('/overview') ? { data: { data: wards } } : list(beds)
	);
});
afterEach(() => client.clear());

it('shows each bed state as text and opens free and occupied beds', async () => {
	open();
	await expect.element(page.getByText('Ground floor · Male patients')).toBeVisible();
	await expect.element(page.getByText('Occupied: 1 of 4')).toBeVisible();
	for (const state of ['Available', 'Occupied', 'Cleaning', 'Maintenance', 'Inactive'])
		await expect.element(tiles.getByText(state, { exact: true })).toBeVisible();
	expect(tiles.getByRole('button').elements()).toHaveLength(2);
	await page.getByRole('button', { name: 'Bed 1: Available. Assign patient' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ context: expect.objectContaining({ mode: 'assign' }) })
	);
	await page.getByRole('button', { name: 'Bed 2: Occupied. See patient' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ context: expect.objectContaining({ mode: 'view' }) })
	);
});
it('opens a bed in cleaning only with beds.update', async () => {
	access.permissions = new Set([
		PERMISSIONS.WARDS_READ,
		PERMISSIONS.BEDS_READ,
		PERMISSIONS.BEDS_UPDATE
	]);
	open();
	await page.getByRole('button', { name: 'Bed 3: Cleaning. Mark as ready' }).click();
	expect(tiles.getByRole('button').elements()).toHaveLength(1);
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ context: expect.objectContaining({ mode: 'ready' }) })
	);
});
it('opens only occupied beds without beds.manage', async () => {
	access.permissions.delete(PERMISSIONS.BEDS_MANAGE);
	open();
	await expect.element(page.getByRole('button', { name: /^Bed 2: Occupied/ })).toBeVisible();
	expect(tiles.getByRole('button').elements()).toHaveLength(1);
});
it('shows the beds but no patients without admissions.read', async () => {
	access.permissions.delete(PERMISSIONS.ADMISSIONS_READ);
	open();
	await expect.element(tiles.getByText('Occupied', { exact: true })).toBeVisible();
	await expect.element(tiles.getByRole('button')).not.toBeInTheDocument();
	expect(vi.mocked(server.get).mock.calls.some(([path]) => path.startsWith('/admissions'))).toBe(
		false
	);
});
it('does not assign beds in a closed ward', async () => {
	wards = overview({ is_active: false });
	open();
	await expect.element(page.getByText(/New assignments are unavailable/)).toBeVisible();
	await expect
		.element(page.getByRole('button', { name: /Assign patient/ }))
		.not.toBeInTheDocument();
});
it('shows an error and an empty ward as different things', async () => {
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/overview')) return { data: { data: wards } };
		throw refusal(500, '', 'Beds unavailable');
	});
	const first = open();
	await expect.element(page.getByText('Failed to load beds')).toBeVisible();
	first.unmount();
	client.clear();
	vi.mocked(server.get).mockImplementation(async (path) =>
		path.endsWith('/overview') ? { data: { data: wards } } : list([])
	);
	open();
	await expect.element(page.getByText('No beds in this ward')).toBeVisible();
});
