import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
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
	catalogue = { items: [], ready: false };
	vi.mocked(server.get).mockReset();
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
		} else if (String(path).endsWith('/options'))
			data = {
				administration_reasons: { withheld: [{ code: 'other', display: 'Other' }] },
				schedule_shortcuts: [
					{ code: 'BD', display: 'Twice a day', times: ['08:00', '20:00'], every_days: 1 }
				],
				routes: [
					{ code: 'oral', display: 'Oral', system: 'local' },
					{ code: 'intravenous', display: 'Intravenous', system: 'local' }
				],
				dose_units: [
					{ code: 'tablet', display: 'Tablet', system: 'local' },
					{ code: 'mg', display: 'mg', system: 'http://unitsofmeasure.org' }
				],
				duration_units: [{ code: 'd', display: 'Days', system: 'http://unitsofmeasure.org' }]
			};
		else if (path === '/medication-catalogue') data = catalogue;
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

it('shows a product with no oral route in search but does not let it be chosen', async () => {
	catalogue = { items: [injection, product({})], ready: true };
	render(Harness, { client });
	const field = page.getByRole('combobox', { name: 'Medication', exact: true });
	await field.click();
	const blocked = page.getByRole('option', { name: /Artesunate 60 MG.*Not given by mouth/ });
	await expect.element(blocked).toBeVisible();
	await expect.element(blocked).toHaveAttribute('aria-disabled', 'true');
	await page.getByRole('option', { name: /Acetaminophen 500 MG.*Also called Paracetamol/ }).click();
	await expect.element(field).toHaveTextContent('Acetaminophen 500 MG Oral Tablet');
	await expect.element(page.getByText(/Oral Tablet · Oral ·\s+RxNorm\s+198440/)).toBeVisible();
});
