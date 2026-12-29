import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { AppModals } from '$lib/store/app/modal-types';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import ModalBank from '$lib/components/modal-bank.svelte';
import Harness from '$lib/components/admissions/tests/harness.svelte';
import { access, ids, list, refusal, uid, visit } from '$lib/components/admissions/tests/fixtures';
import { createClient } from '$lib/components/beds/tests/fixtures';
import { allergyList, eligibility, grants, options, order, record } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => {
	const { default: AppStore } = await import('$lib/store/app/index.svelte');
	const { ids, stores } = await import('$lib/components/admissions/tests/fixtures');
	const app = new AppStore({} as never);
	app.currentTenant = { uid: ids.tenant };
	return { stores: { ...stores, AppStore: app, EncounterStore: {} } };
});
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({ toast: { success: vi.fn() } }));
let client: QueryClient;
let orders: object[];
let records: DoseRecord[];
let listRevision: number;
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const sheet = (name: string) => page.getByRole('dialog', { name });
const posts = () => vi.mocked(server.post).mock.calls;
const minutes = (count: number) =>
	new Date(Math.floor(Date.now() / 60_000 + count) * 60_000).toISOString();
const once = (starts_at = minutes(0), over: object = {}) =>
	order({
		source_encounter_uid: ids.visit,
		give_on_site: true,
		schedule: { kind: 'once', starts_at },
		allowed_actions: ['record_administration'],
		...over
	});
const asNeeded = (over: object = {}) =>
	once(undefined, {
		schedule: {
			kind: 'as_needed',
			starts_at: minutes(-300),
			reason: 'Pain',
			min_interval_hours: 4,
			max_doses_24h: 4
		},
		...over
	});
const inVisit = { encounter_uid: ids.visit, admission_uid: null };
const reply = (_path: string, body: unknown) =>
	Promise.resolve({
		data: { data: { item: record({ ...(body as Partial<DoseRecord>), ...inVisit }) } }
	});
async function open(tab: 'prescriptions' | 'medication-chart' = 'prescriptions') {
	stores.AppStore.toggleModals({
		name: AppModals.ENCOUNTER_DETAILS_MODAL,
		open: true,
		branch_uid: ids.branch,
		encounter_uid: ids.visit,
		tab
	});
	await expect.element(sheet('Encounter details').getByText('CAR/SRH/0512')).toBeVisible();
}
beforeEach(async () => {
	await page.viewport(390, 1400);
	client = createClient();
	access.assigned = true;
	access.permissions = new Set(grants);
	orders = [once()];
	records = [];
	listRevision = 1;
	stores.AppStore.toggleModals();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockReset();
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/context'))
			return {
				data: { data: { uid: ids.branch, name: 'Surulere branch', timezone: 'Africa/Lagos' } }
			};
		if (path.endsWith('/options')) return { data: { data: options } };
		if (path.endsWith('/allergies')) return { data: { data: allergyList(listRevision) } };
		if (path.endsWith('/medication-administrations')) return list(records);
		if (path.endsWith('/prescriptions'))
			return list({ items: orders, eligibility } as never, orders.length);
		if (path.includes('/prescriptions/')) return { data: { data: orders[0] } };
		if (path.endsWith(ids.visit))
			return {
				data: {
					data: {
						...visit(),
						patient: { uid: ids.patient, display_name: 'Musa Garba', patient_no: 'CAR/SRH/0512' },
						patient_tenant_link_uid: uid(41),
						allowed_actions: [],
						encounter_types: [],
						appointment_uids: []
					}
				}
			};
		throw new Error(`Unexpected read: ${path}`);
	});
	render(Harness, { client, Content: ModalBank });
});
afterEach(() => client.clear());

it('gives a marked dose from the visit and returns to the updated prescriptions', async () => {
	const starts_at = minutes(0);
	orders = [once(starts_at)];
	await open();
	await expect.element(page.getByText('Give during the visit')).toBeVisible();
	await button(/^Give Paracetamol/).click();
	await expect.element(sheet('Give dose').getByText('CAR/SRH/0512')).toBeVisible();
	await expect.element(sheet('Encounter details')).not.toBeInTheDocument();
	await expect.element(page.getByText('Allergy: Penicillin')).toBeVisible();
	vi.mocked(server.post).mockImplementation(reply as never);
	orders = [once(starts_at, { allowed_actions: ['stop'] })];
	await button('Save as given').click();
	await expect.element(sheet('Encounter details')).toBeVisible();
	await expect.element(button('View prescription')).toBeVisible();
	await expect.element(button(/^Give Paracetamol/)).not.toBeInTheDocument();
	expect(posts()[0][0]).toBe(
		`/encounters/branch/${ids.branch}/${ids.visit}/prescriptions/${uid(70)}/administrations`
	);
	expect(posts()[0][1]).toMatchObject({
		expected_prescription_revision: 3,
		scheduled_for: starts_at,
		outcome: 'given',
		dose_value: '2',
		allergy_list_revision: 1
	});
});
it.each([
	['the order is taken at home', [], ''],
	[
		'the permission is blocked',
		['record_administration'],
		PERMISSIONS.MEDICATION_ADMINISTRATIONS_RECORD
	]
])('never shows Give when %s', async (_reason, allowed_actions, blocked) => {
	access.permissions.delete(blocked);
	orders = [once(undefined, { give_on_site: !!allowed_actions.length, allowed_actions })];
	await open();
	await expect.element(button('View prescription')).toBeVisible();
	await expect.element(button(/^Give Paracetamol/)).not.toBeInTheDocument();
	await expect.element(button(/^More choices/)).not.toBeInTheDocument();
});
it('offers Missed only for a single dose whose time has passed', async () => {
	orders = [once(minutes(-10)), once(minutes(90), { uid: uid(71) }), asNeeded({ uid: uid(72) })];
	await open();
	for (const [index, shown] of [true, false, false].entries()) {
		await button(/^More choices/)
			.nth(index)
			.click();
		await expect.element(page.getByRole('menuitem', { name: 'Refused' })).toBeVisible();
		expect(!!page.getByRole('menuitem', { name: 'Missed' }).query()).toBe(shown);
		await page.getByRole('menuitem', { name: 'Refused' }).click();
		await expect.element(sheet('Dose refused')).toBeVisible();
		await button('Cancel').click();
		await expect.element(sheet('Encounter details')).toBeVisible();
	}
});
it('shows the last dose of a when-needed order, and when the next one is allowed', async () => {
	orders = [asNeeded()];
	const last = record({ ...inVisit, scheduled_for: null, occurred_at: '2026-12-20T09:00:00Z' });
	records = [
		{ ...last, uid: uid(61), outcome: 'refused', occurred_at: '2026-12-21T09:00:00Z' },
		last
	];
	await open();
	await button(/^Give Paracetamol/).click();
	await expect.element(page.getByText(/Last given 20 Dec 2026, 10:00/)).toBeVisible();
	const failure = refusal(409, 'ADMINISTRATION_TOO_SOON');
	Object.assign(failure.response.data, {
		details: { next_allowed_at: '2026-12-20T13:00:00Z' }
	});
	vi.mocked(server.post).mockRejectedValue(failure);
	await button('Save as given').click();
	await expect
		.element(page.getByText(/too soon.*It can be given from 20 Dec 2026, 14:00/))
		.toBeVisible();
	expect(posts()[0][1]).toMatchObject({ scheduled_for: null });
});
it('never says that no dose was given when the doses cannot be read', async () => {
	access.permissions.delete(PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ);
	orders = [asNeeded()];
	await open();
	await button(/^Give Paracetamol/).click();
	await expect
		.element(page.getByText(/Check the medication chart for earlier doses/))
		.toBeVisible();
	await expect.element(page.getByText(/Not given yet/)).not.toBeInTheDocument();
});
it('asks for the allergy check when the list changed after the order', async () => {
	listRevision = 2;
	await open();
	await button(/^Give Paracetamol/).click();
	await expect.element(page.getByText('Allergies changed after this order')).toBeVisible();
	await expect.element(button('Save as given')).toBeDisabled();
});
it('keeps the entry when the visit has ended, so an earlier time can be entered', async () => {
	await open();
	await button(/^Give Paracetamol/).click();
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ENCOUNTER_NOT_IN_PROGRESS'));
	await button('Save as given').click();
	await expect.element(page.getByText(/This visit has ended/)).toBeVisible();
	await page.getByRole('checkbox', { name: 'Enter an earlier time' }).click();
	await expect.element(button('Save as given')).toBeEnabled();
});
it('says who already recorded the dose and opens the chart of the visit', async () => {
	const starts_at = minutes(0);
	orders = [once(starts_at)];
	records = [record({ ...inVisit, scheduled_for: starts_at, performer_name: 'Kemi Alabi' })];
	await open();
	await button(/^Give Paracetamol/).click();
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ADMINISTRATION_ALREADY_RECORDED'));
	await button('Save as given').click();
	await expect.element(page.getByText(/Kemi Alabi recorded it as given at/)).toBeVisible();
	await expect.element(button('Back to prescriptions')).toBeVisible();
	await button('View medication chart').click();
	await expect
		.element(page.getByRole('tab', { name: 'Medication chart' }))
		.toHaveAttribute('aria-selected', 'true');
	await expect.element(page.getByText(/^Kemi Alabi/)).toBeVisible();
	await expect.element(page.getByText('Before admission')).not.toBeInTheDocument();
	await button(/^Correct entry/).click();
	await expect.element(sheet('Correct entry')).toBeVisible();
});
it('explains an empty chart in a visit', async () => {
	await open('medication-chart');
	await expect.element(page.getByText('Doses given during this visit appear here.')).toBeVisible();
});
