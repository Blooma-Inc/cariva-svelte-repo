import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import server from '$lib/requests';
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
beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	failAllergies = false;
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
				routes: [{ code: 'oral', display: 'Oral', system: 'local' }],
				dose_units: [{ code: 'capsule', display: 'Capsule', system: 'local' }],
				duration_units: [{ code: 'd', display: 'Days', system: 'http://unitsofmeasure.org' }]
			};
		else if (path === '/medication-catalogue') data = { items: [], ready: false };
		else throw new Error(`Unexpected read: ${path}`);
		return { data: { data, message: '', status: 'success', meta: { total: 0 } } };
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
