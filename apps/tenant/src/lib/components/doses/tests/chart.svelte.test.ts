import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
import { access, ids, list, stores, uid } from '$lib/components/admissions/tests/fixtures';
import { createClient } from '$lib/components/beds/tests/fixtures';
import ChartHarness from './chart-harness.svelte';
import { grants, options, record } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({
	stores: (await import('$lib/components/admissions/tests/fixtures')).stores
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
let client: QueryClient;
let records: () => Promise<unknown>;
const text = (value: string | RegExp) => page.getByText(value);
const open = () => render(ChartHarness, { client });

beforeEach(async () => {
	await page.viewport(390, 844);
	client = createClient();
	access.assigned = true;
	access.permissions = new Set(grants);
	records = async () => list([record()]);
	vi.clearAllMocks();
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/medication-administrations')) return records();
		if (path.endsWith('/options')) return { data: { data: options } };
		throw new Error(`Unexpected read: ${path}`);
	});
});
afterEach(() => client.clear());

it('shows each recorded dose with its order, person, time and reason', async () => {
	records = async () => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		return list([
			record({ is_late_entry: true, recorded_at: '2026-12-28T07:30:00Z' }),
			record({
				uid: uid(61),
				outcome: 'withheld',
				scheduled_for: '2026-12-27T21:00:00Z',
				occurred_at: '2026-12-27T21:10:00Z',
				dose_value: null,
				dose_unit: null,
				route: null,
				reason_code: 'nil_by_mouth',
				note: 'Going for a scan.'
			})
		]);
	};
	await open();
	await expect
		.element(page.getByRole('status', { name: 'Loading medication chart' }))
		.toBeVisible();
	await expect
		.element(page.getByRole('heading', { name: 'Paracetamol (acetaminophen) 500 MG Oral Tablet' }))
		.toBeVisible();
	await expect.element(text('Prescribed')).toBeVisible();
	await expect.element(text('Given 06:05, entered 08:30')).toBeVisible();
	await expect.element(page.getByRole('heading', { name: '27 Dec 2026' })).toBeVisible();
	await expect.element(text('Reason: Nil by mouth. Going for a scan.')).toBeVisible();
	await expect.element(text('No dose')).toBeVisible();
});
it('keeps a wrong entry on the chart, struck through, and never offers to correct it again', async () => {
	records = async () =>
		list([
			record({
				status: 'entered_in_error',
				status_reason: 'Entered for the wrong patient.',
				status_changed_by_name: 'Kemi Alabi',
				status_changed_at: '2026-12-28T06:00:00Z',
				allowed_actions: []
			})
		]);
	const { container } = await open();
	await expect.element(text('Entered for the wrong patient.')).toBeVisible();
	await expect.element(text(/Marked by Kemi Alabi, 28 Dec 2026/)).toBeVisible();
	expect(container.querySelector('.line-through')?.textContent).toContain('06:00');
	expect(page.getByRole('button', { name: /Correct entry/ }).query()).toBeNull();
});
it('shows the status of the order now, without asking for the orders', async () => {
	records = async () => list([record({ prescription_status: 'entered-in-error' })]);
	await open();
	await expect.element(text('Entered in error')).toBeVisible();
	expect(vi.mocked(server.get).mock.calls.some(([path]) => path.endsWith('/prescriptions'))).toBe(
		false
	);
});
it('labels doses from the visit before the stay, and corrects them there', async () => {
	const before = record({ admission_uid: null, encounter_uid: ids.visit });
	records = async () =>
		list([record({ uid: uid(61), prescription_uid: uid(71), encounter_uid: uid(90) }), before]);
	await open();
	await expect.element(text('Before admission')).toBeVisible();
	await expect.element(text(/New ward orders do not count these doses/)).toBeVisible();
	expect(text('Before admission').elements()).toHaveLength(1);
	await page
		.getByRole('button', { name: /^Correct entry/ })
		.nth(1)
		.click();
	expect(stores.AppStore.toggleModals).toHaveBeenCalledWith(
		expect.objectContaining({ context: expect.objectContaining({ item: before }) })
	);
});
it('offers Correct entry only with permission and when the server allows it', async () => {
	const view = await open();
	await page.getByRole('button', { name: /^Correct entry for Paracetamol/ }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenCalledWith(
		expect.objectContaining({ name: 'DOSE_CORRECTION_MODAL', open: true })
	);
	await view.unmount();
	access.permissions.delete(PERMISSIONS.MEDICATION_ADMINISTRATIONS_CORRECT);
	const second = await open();
	await expect.element(page.getByText('2 tablets', { exact: true })).toBeVisible();
	expect(page.getByRole('button', { name: /Correct entry/ }).query()).toBeNull();
	await second.unmount();
	access.permissions = new Set(grants);
	client.clear();
	records = async () => list([record({ allowed_actions: [] })]);
	await open();
	await expect.element(page.getByText('2 tablets', { exact: true })).toBeVisible();
	expect(page.getByRole('button', { name: /Correct entry/ }).query()).toBeNull();
});
it('says when there are no doses, and never reads a failure as none', async () => {
	records = async () => list([]);
	const view = await open();
	await expect.element(text('No doses recorded yet')).toBeVisible();
	await view.unmount();
	client.clear();
	records = async () => {
		throw new AxiosError('Network Error');
	};
	await open();
	await expect.element(text(/Doses may have been given/)).toBeVisible();
	expect(text('No doses recorded yet').query()).toBeNull();
	records = async () => list([record()]);
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(text('Funke Ade · 06:05')).toBeVisible();
});
it('says when older doses are not shown yet', async () => {
	let calls = 0;
	records = async () => list([record({ uid: uid(60 + calls++) })], 2);
	await open();
	await expect.element(text('Older doses are not shown yet.')).toBeVisible();
	await page.getByRole('button', { name: 'Show older doses' }).click();
	await vi.waitFor(() =>
		expect(page.getByRole('button', { name: /^Correct entry/ }).elements()).toHaveLength(2)
	);
	expect(text('Older doses are not shown yet.').query()).toBeNull();
});
it('asks for nothing without permission to read doses', async () => {
	access.permissions.delete(PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ);
	await open();
	await expect.element(text('Medication chart unavailable')).toBeVisible();
	expect(
		vi.mocked(server.get).mock.calls.some(([path]) => path.endsWith('/medication-administrations'))
	).toBe(false);
});
