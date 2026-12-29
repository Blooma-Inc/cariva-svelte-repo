import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { doseSession } from '$lib/utils/doses';
import server from '$lib/requests';
import type { RootStore } from '$lib/store/index.svelte';
import Harness from '$lib/components/admissions/tests/harness.svelte';
import {
	access,
	ids,
	list,
	modals,
	refusal,
	stores
} from '$lib/components/admissions/tests/fixtures';
import { createClient } from '$lib/components/beds/tests/fixtures';
import DoseModal from '../dose-modal.svelte';
import { allergyList, dose, grants, options, order, record } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({
	stores: (await import('$lib/components/admissions/tests/fixtures')).stores
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({ toast: { success: vi.fn() } }));
let client: QueryClient;
let listRevision: number;
let allergiesFail: boolean;
let orderFails: boolean;
let taken: DoseRecord[];
const button = (name: string) => page.getByRole('button', { name, exact: true });
const checked = page.getByRole('checkbox', { name: /I have checked these allergies/ });
const posts = () => vi.mocked(server.post).mock.calls;
const closed = () =>
	vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({ name: 'DOSE_MODAL', open: false })
	);
const slot = () => new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
const reply = (_path: string, body: unknown) =>
	Promise.resolve({
		data: { data: { item: record(body as Partial<DoseRecord>), replayed: false } }
	});
function open(outcome: DoseOutcome = 'given', over: Partial<DoseItem> = {}) {
	modals.doseModal = {
		tenantUid: ids.tenant,
		branchUid: ids.branch,
		timezone: 'Africa/Lagos',
		session: doseSession(stores as unknown as RootStore),
		outcome,
		item: dose({ scheduled_for: slot(), ...over })
	};
	return render(Harness, { client, Content: DoseModal });
}
beforeEach(async () => {
	await page.viewport(390, 1400);
	client = createClient();
	listRevision = 1;
	allergiesFail = false;
	orderFails = false;
	taken = [];
	access.assigned = true;
	access.permissions = new Set(grants);
	vi.clearAllMocks();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/options')) return { data: { data: options } };
		if (path.endsWith('/medication-administrations')) return list(taken);
		if (path.endsWith('/allergies')) {
			if (allergiesFail) throw new AxiosError('Network Error');
			return { data: { data: allergyList(listRevision) } };
		}
		if (orderFails) throw new AxiosError('Network Error');
		return { data: { data: order() } };
	});
});
afterEach(() => client.clear());

it('shows who, what and when, then saves the dose', async () => {
	vi.mocked(server.post).mockImplementation(reply as never);
	const scheduled_for = slot();
	await open('given', { scheduled_for, order_notes: 'Check the temperature first.' });
	await expect.element(page.getByText(/CAR\/SRH\/0512 · Male · \d+ years/)).toBeVisible();
	await expect.element(page.getByText('Male ward · Bed 4')).toBeVisible();
	await expect.element(page.getByText('Allergy: Penicillin')).toBeVisible();
	await expect.element(page.getByText('Instructions: Take with water.')).toBeVisible();
	await expect.element(page.getByText('Order note: Check the temperature first.')).toBeVisible();
	await expect.element(page.getByText(/Ordered by Amina Bello/)).toBeVisible();
	await button('Save as given').click();
	await closed();
	expect(posts()[0][1]).toMatchObject({
		expected_prescription_revision: 3,
		scheduled_for,
		outcome: 'given',
		dose_value: '2',
		dose_unit: 'tablet',
		route: 'oral',
		reason_code: null,
		allergies_acknowledged: false,
		allergy_list_revision: 1
	});
});
it.each([
	['withheld', 'Withhold dose', 'Nil by mouth', 'nil_by_mouth'],
	['refused', 'Dose refused', 'Patient refused', 'patient_refused'],
	['missed', 'Dose missed', 'Patient was away', 'patient_absent']
] as const)('needs a reason to save a dose as %s', async (outcome, title, label, reason_code) => {
	vi.mocked(server.post).mockImplementation(reply as never);
	await open(outcome);
	await expect.element(page.getByRole('heading', { name: title })).toBeVisible();
	await expect.element(page.getByText(label, { exact: true })).toBeVisible();
	await button(`Save as ${outcome}`).click();
	await expect.element(page.getByText('Choose a reason.')).toBeVisible();
	expect(posts()).toHaveLength(0);
	await page.getByText(label, { exact: true }).click();
	await button(`Save as ${outcome}`).click();
	await closed();
	expect(posts()[0][1]).toMatchObject({ outcome, reason_code, dose_value: null });
});
it('asks why a dose is smaller, and refuses a bigger one', async () => {
	await open();
	const amount = page.getByLabelText('Dose given (tablets)');
	await amount.fill('3');
	await button('Save as given').click();
	await expect.element(page.getByText(/A bigger dose needs a new order\.$/).last()).toBeVisible();
	await amount.fill('1');
	await button('Save as given').click();
	await expect.element(page.getByText('Choose a reason.')).toBeVisible();
	expect(posts()).toHaveLength(0);
});
it('says that a smaller and early dose needs a note', async () => {
	await open('given', { scheduled_for: new Date(Date.now() + 2 * 3_600_000).toISOString() });
	await page.getByLabelText('Dose given (tablets)').fill('1');
	await page.getByText('Given early', { exact: true }).click();
	await expect
		.element(page.getByLabelText('Note (needed for a dose that is both smaller and early)'))
		.toBeVisible();
	await button('Save as given').click();
	await expect
		.element(page.getByText('Write a note for a dose that is both smaller and early.'))
		.toBeVisible();
	expect(posts()).toHaveLength(0);
});
it('keeps Save off until the changed allergies are checked', async () => {
	vi.mocked(server.post).mockImplementation(reply as never);
	listRevision = 2;
	await open();
	await expect.element(page.getByText('Allergies changed after this order')).toBeVisible();
	await expect.element(button('Save as given')).toBeDisabled();
	await button('View allergy list').click();
	expect(stores.AppStore.toggleModals).toHaveBeenCalledWith(
		expect.objectContaining({ name: 'ENCOUNTER_DETAILS_MODAL', tab: 'allergies' })
	);
	await checked.click();
	await button('Save as given').click();
	await closed();
	expect(posts()[0][1]).toMatchObject({ allergies_acknowledged: true, allergy_list_revision: 2 });
});
it('asks again when the allergies change while saving', async () => {
	vi.mocked(server.post).mockImplementationOnce(() => {
		listRevision = 2;
		return Promise.reject(refusal(409, 'ADMINISTRATION_ALLERGIES_CHANGED'));
	});
	await open();
	await button('Save as given').click();
	await expect.element(page.getByText(/Nothing was saved. The allergies changed/)).toBeVisible();
	await expect.element(button('Save as given')).toBeDisabled();
	vi.mocked(server.post).mockImplementation(reply as never);
	await checked.click();
	await button('Save as given').click();
	await closed();
	expect(posts()[1][1]).toMatchObject({ allergies_acknowledged: true, allergy_list_revision: 2 });
});
it('cannot save when the allergies do not load, and warns when the instructions do not', async () => {
	allergiesFail = true;
	orderFails = true;
	await open();
	await expect.element(page.getByText('Couldn’t check the allergies')).toBeVisible();
	await expect
		.element(page.getByText('Couldn’t load the instructions on this order.'))
		.toBeVisible();
	await expect.element(button('Save as given')).toBeDisabled();
	allergiesFail = false;
	await button('Try again').click();
	await expect.element(button('Save as given')).toBeEnabled();
});
it('retries an unconfirmed dose with the same key and time', async () => {
	vi.mocked(server.post).mockRejectedValueOnce(new AxiosError('Network Error'));
	await open();
	await button('Save as given').click();
	await expect.element(page.getByText('We could not confirm this was saved')).toBeVisible();
	await expect.element(button('Save as given')).toBeDisabled();
	vi.mocked(server.post).mockImplementation(reply as never);
	await button('Try again').click();
	await closed();
	expect(posts()[1]).toEqual(posts()[0]);
});
it('says who already recorded the dose', async () => {
	const scheduled_for = slot();
	taken = [record({ scheduled_for, occurred_at: scheduled_for, performer_name: 'Kemi Alabi' })];
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ADMINISTRATION_ALREADY_RECORDED'));
	await open('given', { scheduled_for });
	await button('Save as given').click();
	await expect.element(page.getByText(/Kemi Alabi recorded it as given at/)).toBeVisible();
	await expect.element(page.getByText(/Your entry was not saved/)).toBeVisible();
	await expect
		.element(page.getByText('If you also gave this dose, tell the doctor now.'))
		.toBeVisible();
	await button('View medication chart').click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ name: 'ENCOUNTER_DETAILS_MODAL', tab: 'medication-chart' })
	);
});
it('stops when the order changed', async () => {
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'PRESCRIPTION_REVISION_CONFLICT'));
	await open();
	await button('Save as given').click();
	await expect.element(page.getByText(/The order changed/)).toBeVisible();
	expect(button('Save as given').query()).toBeNull();
});
it('needs an earlier time for an order that has ended', async () => {
	await open('given', { prescription_status: 'stopped' });
	await expect.element(page.getByText(/This order has ended \(stopped\)/)).toBeVisible();
	await button('Save as given').click();
	await expect.element(page.getByText('Enter the date and time.')).toBeVisible();
	expect(posts()).toHaveLength(0);
});
