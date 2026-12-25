import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import server from '$lib/requests';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: {
			currentTenant: { uid: 'tenant' },
			isOpen: { ALLERGY_MODAL: true },
			allergyModal: {
				tenantUid: 'tenant',
				patientUid: 'patient',
				linkUid: 'link',
				branchUid: 'branch',
				encounterUid: 'encounter',
				patientName: 'Nneka Okafor',
				encounterNo: 'ENC/2026/000001',
				timezone: 'Africa/Lagos',
				session: 'viewer',
				mode: 'create'
			},
			toggleModals: vi.fn()
		},
		AuthStore: { sessionKey: 'viewer', user: { branch_assignments: [] } },
		PermissionStore: { can: () => true }
	}
}));
vi.mock('$lib/utils/allergies', async (original) => ({
	...(await original<typeof import('$lib/utils/allergies')>()),
	allergySession: () => 'viewer',
	canWriteAllergies: () => true,
	canReadAllergies: () => true
}));
vi.mock('$lib/utils/encounter-workspace', async (original) => ({
	...(await original<typeof import('$lib/utils/encounter-workspace')>()),
	canReadEncounters: () => true,
	encounterViewer: () => 'viewer'
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
const listPath = '/patients/patient/allergies';
const encounterPath = '/encounters/branch/branch/encounter';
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
const records: Record<string, unknown> = {
	[listPath]: { items: [], summary },
	[encounterPath]: {
		uid: 'encounter',
		tenant_uid: 'tenant',
		branch_uid: 'branch',
		patient_uid: 'patient',
		patient_tenant_link_uid: 'link',
		status: 'in_progress'
	}
};
let client: QueryClient;
let pending: Map<string, (response: unknown) => void>;
beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	pending = new Map();
	vi.mocked(server.get).mockReset();
	vi.mocked(server.get).mockImplementation(
		(path) => new Promise((resolve) => pending.set(String(path), resolve))
	);
});
afterEach(() => client.clear());
function complete(path: string) {
	pending.get(path)?.({
		data: { data: records[path], status: 'success', message: '', meta: null }
	});
}

it.each([listPath, encounterPath])('opens the risk form when %s finishes last', async (last) => {
	render(Harness, { client });
	await expect.element(page.getByLabelText('Loading allergy editor')).toBeVisible();
	await expect.poll(() => pending.size).toBe(2);
	complete(last === listPath ? encounterPath : listPath);
	await expect
		.poll(
			() =>
				client
					.getQueryCache()
					.getAll()
					.filter((q) => q.state.status === 'success').length
		)
		.toBe(1);
	complete(last);
	await expect
		.element(page.getByRole('textbox', { name: 'Substance, product or class', exact: true }))
		.toBeEnabled();
	await expect.element(page.getByLabelText('Loading allergy editor')).not.toBeInTheDocument();
});

it('shows a recoverable error when a required read fails', async () => {
	render(Harness, { client });
	await expect.poll(() => pending.size).toBe(2);
	complete(encounterPath);
	pending.get(listPath)?.({ data: { data: null, message: '', status: 'success', meta: null } });
	await expect
		.element(page.getByRole('heading', { name: 'Couldn’t load allergy editor' }))
		.toBeVisible();
	await expect.element(page.getByLabelText('Loading allergy editor')).not.toBeInTheDocument();
});

it('keeps entered text mounted during a background refresh', async () => {
	render(Harness, { client });
	await expect.poll(() => pending.size).toBe(2);
	complete(listPath);
	complete(encounterPath);
	const substance = page.getByRole('textbox', { name: 'Substance, product or class', exact: true });
	await expect.element(substance).toBeEnabled();
	await substance.fill('Amoxicillin');
	pending.clear();
	void client.invalidateQueries();
	await expect.poll(() => pending.size).toBe(2);
	await expect.element(substance).toHaveValue('Amoxicillin');
	await expect.element(substance).toBeDisabled();
	complete(listPath);
	complete(encounterPath);
	await expect.element(substance).toBeEnabled();
	await expect.element(substance).toHaveValue('Amoxicillin');
});
