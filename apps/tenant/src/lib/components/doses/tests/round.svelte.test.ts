import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
import { access, ids, list, stores, uid } from '$lib/components/admissions/tests/fixtures';
import { createClient } from '$lib/components/beds/tests/fixtures';
import RoundHarness from './round-harness.svelte';
import { dose, grants, record } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({
	stores: (await import('$lib/components/admissions/tests/fixtures')).stores
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
let client: QueryClient;
let scheduled: DoseItem[];
let asNeeded: DoseItem[];
let fails: boolean;
let delay: number;
const hours = (count: number) => new Date(Date.now() + count * 3_600_000).toISOString();
const text = (value: string | RegExp) => page.getByText(value);
const button = (name: string | RegExp) => page.getByRole('button', { name });
const open = () => render(RoundHarness, { client });
const doseCalls = () =>
	vi
		.mocked(server.get)
		.mock.calls.filter(([path]) => path.endsWith('/doses'))
		.map(([, config]) => config?.params);

beforeEach(async () => {
	await page.viewport(1440, 1200);
	localStorage.clear();
	client = createClient();
	access.assigned = true;
	access.permissions = new Set([...grants, PERMISSIONS.WARDS_READ]);
	fails = false;
	delay = 0;
	scheduled = [
		dose({ state: 'overdue', scheduled_for: hours(-2) }),
		dose({ prescription_uid: uid(71), scheduled_for: hours(0) }),
		dose({ prescription_uid: uid(72), state: 'upcoming', scheduled_for: hours(3) })
	];
	asNeeded = [];
	vi.clearAllMocks();
	vi.mocked(server.get).mockImplementation(async (path, config) => {
		if (path.endsWith('/wards')) return list([{ uid: ids.ward, name: 'Male ward' }]) as never;
		await new Promise((resolve) => setTimeout(resolve, delay));
		if (fails) throw new AxiosError('Network Error');
		return list(config?.params?.kind === 'as_needed' ? asNeeded : scheduled);
	});
});
afterEach(() => client.clear());

it('shows each patient with their doses, counts and allergies', async () => {
	delay = 300;
	scheduled[0].allergies_changed_since_order = true;
	scheduled.push(
		dose({
			prescription_uid: uid(73),
			state: 'recorded',
			allowed_actions: [],
			record: record({ dose_value: '1', performer_name: 'Kemi Alabi' })
		})
	);
	await open();
	await expect.element(page.getByRole('status', { name: 'Loading doses' })).toBeVisible();
	await expect.element(page.getByRole('heading', { name: 'Musa Garba' })).toBeVisible();
	await expect.element(text('Male ward · Bed 4')).toBeVisible();
	await expect.element(text('Allergy: Penicillin')).toBeVisible();
	await expect.element(text('Allergies changed after an order was written')).toBeVisible();
	for (const count of ['1 overdue', '1 due now', '1 upcoming'])
		await expect.element(text(count)).toBeVisible();
	await expect.element(text(/by Kemi Alabi/)).toBeVisible();
	await expect.element(text('1 tablet by mouth')).toBeVisible();
	expect(button(/^Give Paracetamol/).elements()).toHaveLength(3);
	expect(vi.mocked(server.get).mock.calls.some(([path]) => path.endsWith('/allergies'))).toBe(
		false
	);
	const [timed, needed] = doseCalls();
	expect(timed).toMatchObject({ kind: 'scheduled', limit: 100, offset: 0 });
	expect(Date.parse(timed.to) - Date.parse(timed.from)).toBe(6 * 3_600_000 + 60_000);
	expect(needed).toEqual({ kind: 'as_needed', ward_uid: undefined, limit: 100, offset: 0 });
});
it('names the first active allergy, counts the rest, and never reads an empty list as none', async () => {
	scheduled[0].allergy_summary = {
		...scheduled[0].allergy_summary,
		active_risk_count: 2,
		active_risks: [
			{ substance: 'Artesunate', criticality: 'high' },
			{ substance: 'Peanut', criticality: 'low' }
		]
	};
	const view = await open();
	await expect.element(text('Allergy: Artesunate')).toBeVisible();
	await expect.element(text('1 more')).toBeVisible();
	await view.unmount();
	client.clear();
	scheduled[0].allergy_summary = {
		...scheduled[0].allergy_summary,
		assessment_state: 'not_assessed',
		active_risk_count: 0,
		active_risks: []
	};
	await open();
	await expect.element(text('Allergies not assessed')).toBeVisible();
});
it('opens the right sheet, and never offers Missed for a dose that is not due', async () => {
	await open();
	await button(/^Give Paracetamol/)
		.first()
		.click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({
			name: 'DOSE_MODAL',
			open: true,
			context: expect.objectContaining({ outcome: 'given' })
		})
	);
	await button(/^More choices/)
		.nth(2)
		.click();
	await expect.element(page.getByRole('menuitem', { name: 'Refused' })).toBeVisible();
	expect(page.getByRole('menuitem', { name: 'Missed' }).query()).toBeNull();
	await page.getByRole('menuitem', { name: 'Withhold' }).click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ context: expect.objectContaining({ outcome: 'withheld' }) })
	);
});
it.each(['the permission', 'the server action'])('is read-only without %s', async (missing) => {
	if (missing === 'the permission')
		access.permissions.delete(PERMISSIONS.MEDICATION_ADMINISTRATIONS_RECORD);
	else scheduled.forEach((item) => (item.allowed_actions = []));
	await open();
	await expect.element(text('1 overdue')).toBeVisible();
	expect(button(/^Give/).query()).toBeNull();
	expect(button(/^More choices/).query()).toBeNull();
});
it('holds back a when-needed dose until it can be given again', async () => {
	const needed = { kind: 'as_needed', scheduled_for: null, state: null };
	asNeeded = [
		dose({ ...needed, last_given_at: hours(-30), next_allowed_at: hours(2) }),
		dose({ ...needed, prescription_uid: uid(75), next_allowed_at: hours(-1) })
	];
	scheduled = [];
	await open();
	await expect.element(page.getByRole('heading', { name: 'When needed' })).toBeVisible();
	await expect.element(text(/^Can be given from/)).toBeVisible();
	await expect.element(text(/^Last given \d+ \w+ \d{4}, \d\d:\d\d$/)).toBeVisible();
	await expect.element(button(/^Give/).first()).toBeDisabled();
	await expect.element(text('Can be given now')).toBeVisible();
	await expect.element(button(/^Give/).nth(1)).toBeEnabled();
});
it('filters by state and by ward, and remembers the ward', async () => {
	const view = await open();
	await expect.element(text('1 overdue')).toBeVisible();
	await button('State').click();
	await text('Recorded').click();
	await expect.element(text('No matching doses')).toBeVisible();
	await expect.element(text('1 overdue')).toBeVisible();
	await button('Show every state').click();
	await page.getByRole('button', { name: 'Ward', exact: true }).click();
	await page.getByText('Male ward', { exact: true }).click();
	await vi.waitFor(() => expect(doseCalls().at(-1).ward_uid).toBe(ids.ward));
	await expect.element(text('Surulere branch · Male ward')).toBeVisible();
	await view.unmount();
	client.clear();
	vi.mocked(server.get).mockClear();
	await open();
	await vi.waitFor(() => expect(doseCalls()[0]?.ward_uid).toBe(ids.ward));
});
it('forgets a saved ward that no longer exists', async () => {
	localStorage.setItem(`round-ward:${ids.actor}:${ids.branch}`, uid(500));
	await open();
	await expect.element(text('Surulere branch · All wards')).toBeVisible();
	await vi.waitFor(() => expect(doseCalls().at(-1).ward_uid).toBeUndefined());
});
it('says when nothing is due', async () => {
	scheduled = [];
	await open();
	await expect.element(text(/^No doses due from \d\d:00 to \d\d:00$/)).toBeVisible();
	await expect.element(text(/Older doses with no record would still show here/)).toBeVisible();
});
it('never reads a failure as no doses, and keeps an old list with a warning', async () => {
	fails = true;
	await open();
	await expect.element(text('There may be doses due. Do not assume there are none.')).toBeVisible();
	expect(text(/No doses due/).query()).toBeNull();
	fails = false;
	await button('Try again').click();
	await expect.element(text('1 overdue')).toBeVisible();
	fails = true;
	await button(/^Updated/).click();
	await expect.element(text('This list may be out of date')).toBeVisible();
	await expect.element(page.getByRole('heading', { name: 'Musa Garba' })).toBeVisible();
	fails = false;
	await button('Try again').click();
	await vi.waitFor(() => expect(text('This list may be out of date').query()).toBeNull());
});
it('refuses the page without every permission it needs, and without a branch', async () => {
	access.permissions.delete(PERMISSIONS.ALLERGIES_READ);
	const view = await open();
	await expect.element(text(/permission to view the medication round/)).toBeVisible();
	await view.unmount();
	access.permissions = new Set(grants);
	access.assigned = false;
	await open();
	await expect.element(text('No branch assigned')).toBeVisible();
	expect(doseCalls()).toHaveLength(0);
});
