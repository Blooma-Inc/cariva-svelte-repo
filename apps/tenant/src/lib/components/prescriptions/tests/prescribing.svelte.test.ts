import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AxiosError } from 'axios';
import Harness from './harness.svelte';
import Content from '../prescription-content.svelte';
import server from '$lib/requests';
import '../../../../routes/layout.css';
const context = vi.hoisted(() => ({
	tenantUid: '8186b124-f8f4-41df-90c8-f8260d039fc1',
	patientUid: '8186b124-f8f4-41df-90c8-f8260d039fc2',
	linkUid: '8186b124-f8f4-41df-90c8-f8260d039fc3',
	branchUid: '8186b124-f8f4-41df-90c8-f8260d039fc4',
	encounterUid: '8186b124-f8f4-41df-90c8-f8260d039fc5',
	patientName: 'Nneka Okafor',
	encounterNo: 'ENC/2026/000002',
	timezone: 'Africa/Lagos',
	session: 'viewer',
	inpatient: false,
	mode: 'create'
}));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: {
			currentTenant: { uid: context.tenantUid },
			isOpen: { PRESCRIPTION_MODAL: true },
			prescriptionModal: context,
			toggleModals: vi.fn()
		},
		AuthStore: { sessionKey: 'viewer' },
		PermissionStore: { can: () => true }
	}
}));
vi.mock('$lib/utils/prescriptions', async (original) => ({
	...(await original<typeof import('$lib/utils/prescriptions')>()),
	prescriptionSession: () => 'viewer',
	canAccessPrescriptions: () => true
}));
vi.mock('$lib/utils/allergies', async (original) => ({
	...(await original<typeof import('$lib/utils/allergies')>()),
	allergySession: () => 'viewer',
	canReadAllergies: () => true
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const summary = {
	assessment_state: 'not_assessed',
	active_risk_count: 0,
	high_criticality_count: 0,
	unknown_criticality_count: 0,
	historical_count: 0,
	list_revision: 0,
	last_review: null,
	review_is_current: false
};
let client: QueryClient;
let failAllergies = false;
let failOptions = false;
let token = 'signed-token';
let catalogue: { items: PrescriptionCatalogueItem[]; ready: boolean };
const product = (changes: Partial<PrescriptionCatalogueItem>): PrescriptionCatalogueItem => ({
	uid: '8186b124-f8f4-41df-90c8-f8260d039fd1',
	system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
	code: '198440',
	version: '2026-12',
	display: 'Acetaminophen 500 MG Oral Tablet',
	term_type: 'SCD',
	ingredients: [
		{
			code: '161',
			display: 'Acetaminophen',
			numerator_value: '500',
			numerator_unit: 'MG',
			denominator_value: '1',
			denominator_unit: 'tablet'
		}
	],
	dosage_form: { code: '317541', display: 'Oral Tablet' },
	routes: ['oral'],
	dose_units: ['tablet', 'mg'],
	source_uri: 'https://rxnav.nlm.nih.gov/REST/rxcui/198440/historystatus.json',
	matched_alias: 'Paracetamol',
	catalogue_revision: 1,
	is_active: true,
	is_selectable: true,
	...changes
});
const injection = product({
	uid: '8186b124-f8f4-41df-90c8-f8260d039fd2',
	system: 'urn:cariva:medication-product',
	code: 'CAR-ART-60',
	display: 'Artesunate 60 MG Powder for Injection',
	term_type: null,
	dosage_form: { code: 'injection', display: 'Injection' },
	routes: ['intravenous', 'intramuscular'],
	dose_units: ['mg', 'vial'],
	source_uri: null,
	matched_alias: null
});
beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	failAllergies = false;
	failOptions = false;
	token = 'signed-token';
	context.inpatient = false;
	catalogue = { items: [], ready: false };
	vi.mocked(server.get).mockReset();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockImplementation(async (path) => {
		let data: unknown;
		if (String(path).endsWith('/prescribing-context'))
			data = {
				patient_uid: context.patientUid,
				eligibility: { can_create: true, reason: null },
				allergy_summary: summary,
				allergy_read_token: token,
				token_valid_for_seconds: 900
			};
		else if (String(path).endsWith('/allergies')) {
			if (failAllergies) throw new Error('Allergy read unavailable');
			data = { items: [], summary };
		} else if (String(path).endsWith('/options')) {
			if (failOptions) throw new Error('Options unavailable');
			data = {
				administration_reasons: { withheld: [{ code: 'other', display: 'Other' }] },
				schedule_shortcuts: [
					{ code: 'BD', display: 'Twice a day', times: ['08:00', '20:00'], every_days: 1 }
				],
				routes: [
					{ code: 'oral', display: 'Oral', system: 'local' },
					{ code: 'intravenous', display: 'Intravenous', system: 'local' },
					{ code: 'intramuscular', display: 'Intramuscular', system: 'local' }
				],
				dose_units: [
					{ code: 'tablet', display: 'Tablet', system: 'local' },
					{ code: 'mg', display: 'mg', system: 'http://unitsofmeasure.org' },
					{ code: 'vial', display: 'Vial', system: 'local' }
				],
				duration_units: [{ code: 'd', display: 'Days', system: 'http://unitsofmeasure.org' }]
			};
		} else if (path === '/medication-catalogue') data = catalogue;
		else if (String(path).startsWith('/medication-catalogue/'))
			data = catalogue.items.find((i) => String(path).endsWith(i.uid));
		else throw new Error(`Unexpected read: ${path}`);
		return {
			data: { data, message: '', status: 'success', meta: { total: catalogue.items.length } }
		};
	});
});
afterEach(() => client.clear());
it('leaves loading and explains an unloaded catalogue without enabling prescribing', async () => {
	render(Harness, { client });
	await expect
		.element(page.getByRole('heading', { name: 'Medication catalogue not loaded' }))
		.toBeVisible();
	await expect.element(page.getByLabelText('Loading prescription editor')).not.toBeInTheDocument();
	await expect.element(page.getByRole('button', { name: 'Add to list' })).toBeDisabled();
	await expect
		.element(
			page.getByRole('checkbox', { name: 'I have reviewed the displayed allergy information.' })
		)
		.toBeEnabled();
});
it('blocks acknowledgement when the full allergy collection cannot load', async () => {
	failAllergies = true;
	render(Harness, { client });
	await expect
		.element(page.getByRole('heading', { name: 'Medication catalogue not loaded' }))
		.toBeVisible();
	await expect
		.element(
			page.getByRole('checkbox', { name: 'I have reviewed the displayed allergy information.' })
		)
		.toBeDisabled();
	await expect.element(page.getByRole('button', { name: 'Add to list' })).toBeDisabled();
});

const combobox = () => page.getByRole('combobox', { name: 'Medication', exact: true });
async function pick(trigger: RegExp, option: string | RegExp) {
	await page.getByRole('button', { name: trigger }).click();
	await page.getByRole('option', { name: option, exact: true }).click();
}
async function fillOrder(howOften = 'BD · Twice a day') {
	catalogue = { items: [product({}), injection], ready: true };
	render(Harness, { client });
	await fillTablet(howOften);
}
async function fillTablet(howOften = 'BD · Twice a day') {
	await combobox().click();
	await page.getByRole('option', { name: /^Paracetamol/ }).click();
	await page.getByLabelText('Dose', { exact: true }).fill('1');
	await pick(/^Dose unit/, 'Tablet');
	await pick(/^How often/, howOften);
	await page.getByLabelText('Patient instructions').fill('Take with water.');
}
async function fillDuration() {
	await page.getByLabelText('For how long').fill('5');
	await pick(/^Days or weeks/, 'Days');
}
const acknowledge = () =>
	page
		.getByRole('checkbox', { name: 'I have reviewed the displayed allergy information.' })
		.click();
async function review() {
	await page.getByRole('button', { name: 'Add to list' }).click();
}
const refusal = (status: number, code: string, details: unknown = undefined) =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, details, message: 'Raw server text', status } }
	});
const batch = (call = 0) => vi.mocked(server.post).mock.calls[call][1] as PrescriptionBatchPayload;
const sent = (call = 0) => batch(call).items[0];
const key = (call = 0) =>
	(vi.mocked(server.post).mock.calls[call][2] as { headers: Record<string, string> }).headers[
		'Idempotency-Key'
	];
it('lets an injection be chosen and offers only its own routes and units', async () => {
	catalogue = { items: [injection, product({})], ready: true };
	render(Harness, { client });
	await combobox().click();
	await page.getByRole('option', { name: /Artesunate 60 MG/ }).click();
	await page.getByRole('button', { name: /^Dose unit/ }).click();
	await expect.element(page.getByRole('option', { name: 'Vial' })).toBeVisible();
	await expect.element(page.getByRole('option', { name: 'Tablet' })).not.toBeInTheDocument();
	await page.getByRole('option', { name: 'mg' }).click();
	await page.getByRole('button', { name: /^Route/ }).click();
	await expect.element(page.getByRole('option', { name: 'Oral' })).not.toBeInTheDocument();
	await page.getByRole('option', { name: 'Intravenous' }).click();
	await expect.element(page.getByText(/does not work out an infusion rate/)).toBeVisible();
});
it('shows the local name first with the catalogue name beside it', async () => {
	catalogue = { items: [product({})], ready: true };
	render(Harness, { client });
	await combobox().click();
	await page
		.getByRole('option', { name: 'Paracetamol (acetaminophen) 500 MG Oral Tablet' })
		.click();
	await expect
		.element(combobox())
		.toHaveTextContent('Paracetamol (acetaminophen) 500 MG Oral Tablet');
	await expect
		.element(page.getByText('Catalogue name: Acetaminophen 500 MG Oral Tablet'))
		.toBeVisible();
	await expect.element(page.getByRole('button', { name: 'Route: Oral' })).toBeVisible();
});
it('fills dose times from the server, reviews in words and retries with the same key', async () => {
	await fillOrder();
	await expect
		.element(page.getByRole('spinbutton', { name: /hour/i }).nth(1))
		.toHaveTextContent('20');
	await fillDuration();
	await review();
	await expect
		.element(
			page.getByText(
				/^1 tablet by mouth, twice a day at 08:00 and 20:00, for 5 days\. First dose (today|tomorrow), (08|20):00\.$/
			)
		)
		.toBeVisible();
	vi.mocked(server.post).mockRejectedValue(new Error('Connection lost'));
	await acknowledge();
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await page.getByRole('button', { name: 'Retry request' }).click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalledTimes(2));
	expect(key(1)).toBe(key(0));
	expect(sent(1)).toEqual(sent(0));
	expect(sent()).toMatchObject({
		matched_alias: 'Paracetamol',
		route: 'oral',
		duration_value: 5,
		duration_unit: 'd',
		schedule: { kind: 'times', times: ['08:00', '20:00'], every_days: 1 }
	});
	expect(sent()).not.toHaveProperty('frequency');
	expect(Date.now() - Date.parse(sent().schedule.starts_at)).toBeLessThan(180_000);
});
it('asks what a when-needed order must have', async () => {
	await fillOrder('When needed');
	await fillDuration();
	await review();
	await expect.element(page.getByText('Enter the reason it may be needed.')).toBeVisible();
	await expect.element(page.getByText('Enter a number of hours from 1 to 72.')).toBeVisible();
	await expect.element(page.getByText('Enter a number of doses from 1 to 24.')).toBeVisible();
	await page.getByLabelText('Reason it may be needed').fill('Pain');
	await page.getByLabelText('Shortest gap between doses (hours)').fill('6');
	await page.getByLabelText('Most doses in 24 hours').fill('4');
	await page.getByRole('button', { name: 'Add to list' }).click();
	await expect
		.element(
			page.getByText(
				/when needed for pain, at least 6 hours apart, no more than 4 doses in 24 hours, for 5 days/
			)
		)
		.toBeVisible();
});
it('lets other times be added and removed', async () => {
	await fillOrder('Other times');
	await page.getByRole('button', { name: 'Add a time' }).click();
	await expect.element(page.getByRole('button', { name: 'Remove time 2' })).toBeVisible();
	await page.getByRole('button', { name: 'Remove time 2' }).click();
	await expect.element(page.getByRole('button', { name: 'Remove time 1' })).not.toBeInTheDocument();
	await fillDuration();
	await review();
	await expect.element(page.getByText('Enter a time.')).toBeVisible();
	await expect
		.element(page.getByRole('button', { name: 'Save prescription' }))
		.not.toBeInTheDocument();
});
it('offers until stopped only during a hospital stay', async () => {
	await fillOrder();
	await expect.element(page.getByLabelText('For how long')).toBeVisible();
	await expect
		.element(page.getByRole('checkbox', { name: 'Continue until stopped' }))
		.not.toBeInTheDocument();
});
it('sends no duration when an inpatient order continues until stopped', async () => {
	context.inpatient = true;
	await fillOrder();
	await page.getByRole('checkbox', { name: 'Continue until stopped' }).click();
	await expect.element(page.getByLabelText('For how long')).not.toBeInTheDocument();
	await review();
	vi.mocked(server.post).mockRejectedValue(new Error('Connection lost'));
	await acknowledge();
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalled());
	expect(sent()).toMatchObject({ duration_value: null, duration_unit: null });
});
it('asks for no length when one dose is ordered', async () => {
	await fillOrder('Once');
	await expect.element(page.getByLabelText('For how long')).not.toBeInTheDocument();
	await review();
	await expect
		.element(page.getByText(/1 tablet by mouth, one dose only\. Due today, \d\d:\d\d\./))
		.toBeVisible();
});
const onSite = page.getByRole('checkbox', { name: /Give during this visit/ });
it('marks a single dose to give during the visit, and says so before saving', async () => {
	await fillOrder('Once');
	await expect.element(onSite).not.toBeChecked();
	await onSite.click();
	await review();
	await expect.element(rows().first()).toHaveTextContent('To be given during this visit');
	vi.mocked(server.post).mockRejectedValue(new Error('Connection lost'));
	await acknowledge();
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalled());
	expect(sent()).toMatchObject({ give_on_site: true, schedule: { kind: 'once' } });
});
it('drops the visit choice when the order becomes a repeating one', async () => {
	await fillOrder('When needed');
	await onSite.click();
	await pick(/^How often/, 'BD · Twice a day');
	await expect.element(onSite).not.toBeInTheDocument();
	await fillDuration();
	await review();
	await expect.element(rows().first()).toBeVisible();
	await expect.element(page.getByText('To be given during this visit')).not.toBeInTheDocument();
	vi.mocked(server.post).mockRejectedValue(new Error('Connection lost'));
	await acknowledge();
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalled());
	expect(sent()).not.toHaveProperty('give_on_site');
});
it('never offers the visit choice on a hospital stay', async () => {
	context.inpatient = true;
	await fillOrder('Once');
	await expect.element(page.getByText('When should it be given?')).toBeVisible();
	await expect.element(onSite).not.toBeInTheDocument();
});
it('keeps the order when the server refuses the schedule', async () => {
	await fillOrder();
	await fillDuration();
	await review();
	vi.mocked(server.post).mockRejectedValue(refusal(400, 'INVALID_MEDICATION_REGIMEN'));
	await acknowledge();
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await expect.element(page.getByText(/dose, route or schedule was not accepted/)).toBeVisible();
	await page.getByRole('button', { name: /^Edit Paracetamol/ }).click();
	await expect.element(page.getByLabelText('For how long')).toHaveValue('5');
	await expect
		.element(page.getByRole('spinbutton', { name: /hour/i }).nth(1))
		.toHaveTextContent('20');
});
it('says when the schedule choices cannot load', async () => {
	failOptions = true;
	catalogue = { items: [product({})], ready: true };
	render(Harness, { client });
	await expect
		.element(page.getByRole('heading', { name: 'Couldn’t load prescribing options' }))
		.toBeVisible();
	await expect.element(page.getByRole('button', { name: /^How often/ })).not.toBeInTheDocument();
	await expect.element(page.getByRole('button', { name: 'Add to list' })).toBeDisabled();
});
it('explains that an active order without a schedule has no dose times', async () => {
	const item = {
		uid: 'order',
		status: 'prescribed',
		medication: product({ matched_alias: null }),
		schedule: null,
		dosage_text: '1 tablet three times daily',
		duration_value: 5,
		duration_unit: 'd'
	} as unknown as PrescriptionItem;
	const { rerender } = await render(Content, { item, timezone: 'Africa/Lagos' });
	const notice = page.getByText('No dose times. Write a new order to give this on the ward.');
	await expect.element(notice).toBeVisible();
	await rerender({ item: { ...item, status: 'cancelled' } });
	await expect.element(notice).not.toBeInTheDocument();
});
async function addTwo() {
	await fillOrder();
	await fillDuration();
	await review();
	await page.getByRole('button', { name: 'Add another medication' }).click();
	await expect.element(page.getByRole('heading', { name: 'Medication 2' })).toHaveFocus();
	await combobox().click();
	await page.getByRole('option', { name: /Artesunate 60 MG/ }).click();
	await page.getByLabelText('Dose', { exact: true }).fill('120');
	await pick(/^Dose unit/, 'mg');
	await pick(/^Route/, 'Intravenous');
	await pick(/^How often/, 'Once');
	await page.getByLabelText('Patient instructions').fill('Given slowly by the ward nurse.');
	await review();
	await expect.element(page.getByRole('heading', { name: 'Review 2 prescriptions' })).toBeVisible();
}
const saveTwo = () => page.getByRole('button', { name: 'Save 2 prescriptions' }).click();
const rows = () => page.getByRole('list', { name: 'Medications to save' }).getByRole('listitem');
it('saves several drugs with one allergy check and one key, then retries the same request', async () => {
	await addTwo();
	await saveTwo();
	await expect
		.element(page.getByText('Acknowledge the allergy information before prescribing.'))
		.toBeVisible();
	expect(server.post).not.toHaveBeenCalled();
	await acknowledge();
	vi.mocked(server.post).mockRejectedValue(new Error('Connection lost'));
	await saveTwo();
	await expect.element(page.getByRole('button', { name: /^Remove Artesunate/ })).toBeDisabled();
	await page.getByRole('button', { name: 'Retry request' }).click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalledTimes(2));
	expect(vi.mocked(server.post).mock.calls[1]).toEqual(vi.mocked(server.post).mock.calls[0]);
	expect(vi.mocked(server.post).mock.calls[0][0]).toMatch(/\/prescriptions\/batch$/);
	expect(batch()).toMatchObject({
		allergy_read_token: 'signed-token',
		allergy_acknowledged: true,
		items: [
			{ route: 'oral', duration_value: 5 },
			{ route: 'intravenous', schedule: { kind: 'once' }, duration_value: null }
		]
	});
});
it('edits and removes drugs before saving', async () => {
	await addTwo();
	await page.getByRole('button', { name: /^Edit Paracetamol/ }).click();
	await expect.element(page.getByRole('heading', { name: 'Edit medication' })).toHaveFocus();
	await expect.element(combobox()).toHaveTextContent('Paracetamol (acetaminophen)');
	await expect.element(page.getByLabelText('For how long')).toHaveValue('5');
	await expect.element(page.getByRole('button', { name: 'Back to list' })).toBeVisible();
	await page.getByLabelText('Dose', { exact: true }).fill('2');
	await expect.element(page.getByRole('button', { name: 'Discard and go back' })).toBeVisible();
	await page.getByRole('button', { name: 'Update medication' }).click();
	await expect.element(rows().first()).toHaveTextContent('2 tablets by mouth');
	await expect.element(rows().nth(1)).toHaveTextContent('Artesunate');
	await page.getByRole('button', { name: /^Remove Artesunate/ }).click();
	await expect.element(page.getByRole('button', { name: 'Save prescription' })).toBeVisible();
	await page.getByRole('button', { name: /^Remove Paracetamol/ }).click();
	await expect.element(page.getByRole('button', { name: 'Add to list' })).toBeDisabled();
	await expect.element(combobox()).toBeVisible();
});
it.each([
	['its position', 409, 'MEDICATION_CATALOGUE_CHANGED', { index: 1 }],
	['a field path', 400, 'VALIDATION_ERROR', [{ loc: ['body', 'items', 1, 'dose_value'] }]]
])('marks only the drug refused by %s and keeps the rest', async (_, status, code, details) => {
	await addTwo();
	await acknowledge();
	vi.mocked(server.post).mockRejectedValue(refusal(status, code, details));
	await saveTwo();
	await expect.element(page.getByText(/Edit or remove the marked medication/)).toBeVisible();
	await expect.element(rows().nth(1).getByRole('alert')).toBeVisible();
	await expect.element(rows().first().getByRole('alert')).not.toBeInTheDocument();
	await expect.element(page.getByRole('button', { name: 'Save 2 prescriptions' })).toBeDisabled();
	await page.getByRole('button', { name: /^Edit Artesunate/ }).click();
	await page.getByRole('button', { name: 'Update medication' }).click();
	await expect.element(rows().nth(1).getByRole('alert')).not.toBeInTheDocument();
	await saveTwo();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalledTimes(2));
	expect(batch(1).items).toHaveLength(2);
	expect(batch(1).items.map((line) => line.matched_alias)).toEqual(['Paracetamol', undefined]);
	expect(key(1)).not.toBe(key(0));
});
it('keeps the list and asks for a fresh allergy check when the token is refused', async () => {
	await addTwo();
	await acknowledge();
	token = 'fresh-token';
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'PRESCRIPTION_ALLERGY_READ_REQUIRED'));
	await saveTwo();
	await expect.element(page.getByText(/your list is kept/)).toBeVisible();
	const check = page.getByRole('checkbox', {
		name: 'I have reviewed the displayed allergy information.'
	});
	await expect.element(check).toBeEnabled();
	await expect.element(check).not.toBeChecked();
	expect(rows().elements()).toHaveLength(2);
	await acknowledge();
	await saveTwo();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalledTimes(2));
	expect(batch(1).allergy_read_token).toBe('fresh-token');
	expect(batch(1).items).toEqual(batch(0).items);
});
it('keeps the list when the allergy check runs out before saving', async () => {
	await addTwo();
	await acknowledge();
	const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 901_000);
	await expect.element(page.getByText(/expired or changed.*Your list is kept/)).toBeVisible();
	await expect.element(page.getByRole('button', { name: 'Save 2 prescriptions' })).toBeDisabled();
	await expect
		.element(page.getByText('Refresh the allergy check above before saving.'))
		.toBeVisible();
	expect(rows().elements()).toHaveLength(2);
	later.mockRestore();
});
