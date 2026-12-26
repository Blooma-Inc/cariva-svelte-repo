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
				allergy_read_token: 'signed-token',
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
	await expect.element(page.getByRole('button', { name: 'Review prescription' })).toBeDisabled();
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
	await expect.element(page.getByRole('button', { name: 'Review prescription' })).toBeDisabled();
});

const combobox = () => page.getByRole('combobox', { name: 'Medication', exact: true });
async function pick(trigger: RegExp, option: string | RegExp) {
	await page.getByRole('button', { name: trigger }).click();
	await page.getByRole('option', { name: option, exact: true }).click();
}
async function fillOrder(howOften = 'BD · Twice a day') {
	catalogue = { items: [product({}), injection], ready: true };
	render(Harness, { client });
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
async function review() {
	await page
		.getByRole('checkbox', { name: 'I have reviewed the displayed allergy information.' })
		.click();
	await page.getByRole('button', { name: 'Review prescription' }).click();
}
const refusal = (status: number, code: string, message = 'Raw server text') =>
	Object.assign(new AxiosError(message), {
		response: { status, data: { code, message, status } }
	});
type Sent = { schedule: PrescriptionSchedule } & Record<string, unknown>;
const sent = (call = 0) => vi.mocked(server.post).mock.calls[call][1] as Sent;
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
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await page.getByRole('button', { name: 'Retry request' }).click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalledTimes(2));
	expect(key(1)).toBe(key(0));
	expect(sent(1)).toEqual(sent(0));
	expect(sent()).toMatchObject({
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
	await page.getByRole('button', { name: 'Review prescription' }).click();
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
it('keeps the order when the server refuses the schedule', async () => {
	await fillOrder();
	await fillDuration();
	await review();
	vi.mocked(server.post).mockRejectedValue(refusal(400, 'INVALID_MEDICATION_REGIMEN'));
	await page.getByRole('button', { name: 'Save prescription' }).click();
	await expect.element(page.getByText(/dose, route or schedule was not accepted/)).toBeVisible();
	await page.getByRole('button', { name: 'Back' }).click();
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
	await expect.element(page.getByRole('button', { name: 'Review prescription' })).toBeDisabled();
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
