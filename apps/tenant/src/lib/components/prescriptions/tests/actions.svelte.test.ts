import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AxiosError } from 'axios';
import Harness from './harness.svelte';
import server from '$lib/requests';
import '../../../../routes/layout.css';
const ids = vi.hoisted(() => ({
	tenantUid: '8186b124-f8f4-41df-90c8-f8260d039fc1',
	patientUid: '8186b124-f8f4-41df-90c8-f8260d039fc2',
	linkUid: '8186b124-f8f4-41df-90c8-f8260d039fc3',
	branchUid: '8186b124-f8f4-41df-90c8-f8260d039fc4',
	encounterUid: '8186b124-f8f4-41df-90c8-f8260d039fc5'
}));
const order = vi.hoisted(() => ({ uid: '8186b124-f8f4-41df-90c8-f8260d039fc6' }));
const actor = vi.hoisted(() => '8186b124-f8f4-41df-90c8-f8260d039fc7');
const access = vi.hoisted(() => ({ blocked: [] as string[] }));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: {
			currentTenant: { uid: ids.tenantUid },
			isOpen: { PRESCRIPTION_MODAL: true },
			prescriptionModal: {
				...ids,
				patientName: 'Nneka Okafor',
				encounterNo: 'ENC/2026/000002',
				timezone: 'Africa/Lagos',
				session: 'viewer',
				inpatient: true,
				mode: 'view',
				item: order
			},
			toggleModals: vi.fn()
		},
		AuthStore: { sessionKey: 'viewer' },
		PermissionStore: { can: () => true }
	}
}));
vi.mock('$lib/utils/clinical-notes', async (original) => ({
	...(await original<typeof import('$lib/utils/clinical-notes')>()),
	noteActor: () => actor
}));
vi.mock('$lib/utils/prescriptions', async (original) => ({
	...(await original<typeof import('$lib/utils/prescriptions')>()),
	prescriptionSession: () => 'viewer',
	canAccessPrescriptions: () => true,
	canActOnPrescription: (
		_root: unknown,
		_scope: unknown,
		item: PrescriptionItem,
		action: PrescriptionAction
	) =>
		!access.blocked.includes(action) &&
		item.status === 'prescribed' &&
		item.allowed_actions.includes(action)
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const base: PrescriptionItem = {
	uid: order.uid,
	tenant_uid: ids.tenantUid,
	patient_uid: ids.patientUid,
	patient_tenant_link_uid: ids.linkUid,
	source_branch_uid: ids.branchUid,
	source_encounter_uid: ids.encounterUid,
	revision: 1,
	status: 'prescribed',
	medication: {
		uid: '8186b124-f8f4-41df-90c8-f8260d039fd1',
		code: 'TEST-1',
		version: '2026-12',
		display: 'Test medicine 5 MG Oral Tablet',
		ingredients: [],
		dosage_form: { code: 'tablet', display: 'Oral Tablet' },
		routes: ['oral'],
		dose_units: ['tablet'],
		catalogue_revision: 1,
		is_active: true,
		is_selectable: true
	},
	dose_value: '1',
	dose_unit: 'tablet',
	route: 'oral',
	frequency: 'Twice a day',
	schedule: {
		kind: 'times',
		times: ['08:00', '20:00'],
		every_days: 1,
		starts_at: '2026-12-25T07:00:00Z'
	},
	schedule_timezone: 'Africa/Lagos',
	duration_value: 5,
	duration_unit: 'd',
	patient_instructions: 'Take with water.',
	dosage_text: '1 tablet by mouth twice a day for 5 days',
	notes: null,
	prescriber_uid: actor,
	prescriber_name: 'Abiola Adesina',
	authored_at: '2026-12-25T06:00:00Z',
	allergy_list_revision: 0,
	allergy_acknowledged_by_uid: actor,
	allergy_acknowledged_at: '2026-12-25T06:00:00Z',
	status_reason: null,
	status_changed_by_uid: null,
	status_changed_by_name: null,
	status_changed_at: null,
	no_administrations_confirmed: null,
	allowed_actions: ['cancel', 'stop', 'entered_in_error']
};
const stopped = (reason: string): PrescriptionItem => ({
	...base,
	revision: 2,
	status: 'stopped',
	status_reason: reason,
	status_changed_by_uid: actor,
	status_changed_by_name: 'Abiola Adesina',
	status_changed_at: '2026-12-26T09:00:00Z',
	allowed_actions: []
});
let client: QueryClient;
let current: PrescriptionItem;
const refusal = (status: number, code: string) =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, message: 'Raw server text', status } }
	});
const button = (name: string) => page.getByRole('button', { name, exact: true });
beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	current = base;
	access.blocked = [];
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockReset();
	vi.mocked(server.get).mockImplementation(async () => ({
		data: { data: current, message: '', status: 'success' }
	}));
});
afterEach(() => client.clear());
async function fillStop() {
	await button('Stop prescription').click();
	await expect.element(button('Stop prescription')).toBeDisabled();
	await page.getByLabelText('Reason for stopping').fill('Rash after the second dose');
	await page
		.getByRole('checkbox', { name: 'I confirm that this medication should stop now.' })
		.click();
}
it('explains each action and stops with a reason', async () => {
	render(Harness, { client });
	await expect.element(page.getByRole('heading', { name: 'Which action to use' })).toBeVisible();
	for (const text of [
		'The patient has started it and should not continue.',
		'No dose was given.',
		'The order was a mistake.'
	])
		await expect.element(page.getByText(text, { exact: true })).toBeVisible();
	await fillStop();
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: stopped('Rash after the second dose'), replayed: false } }
	});
	await button('Stop prescription').click();
	await expect.element(page.getByRole('heading', { name: 'Prescription stopped' })).toBeVisible();
	const [path, body] = vi.mocked(server.post).mock.calls[0];
	expect(path).toMatch(new RegExp(`/prescriptions/${order.uid}/stop$`));
	expect(body).toEqual({ expected_revision: 1, reason: 'Rash after the second dose' });
});
it.each([
	['the server does not allow it', { ...base, allowed_actions: ['cancel'] }, []],
	['the permission is blocked', base, ['stop']]
])('hides Stop when %s', async (_, item, blocked) => {
	current = item;
	access.blocked = blocked;
	render(Harness, { client });
	await expect.element(button('Cancel prescription')).toBeVisible();
	await expect.element(button('Stop prescription')).not.toBeInTheDocument();
});
it('offers no action on a stopped order', async () => {
	current = stopped('Finished early');
	render(Harness, { client });
	await expect.element(page.getByText('Reason: Finished early')).toBeVisible();
	for (const name of ['Stop prescription', 'Cancel prescription', 'Mark entered in error'])
		await expect.element(button(name)).not.toBeInTheDocument();
});
it('keeps an unconfirmed stop and retries it with the same key', async () => {
	render(Harness, { client });
	await fillStop();
	vi.mocked(server.post).mockRejectedValue(new Error('Connection lost'));
	await button('Stop prescription').click();
	await button('Retry request').click();
	await vi.waitFor(() => expect(server.post).toHaveBeenCalledTimes(2));
	expect(vi.mocked(server.post).mock.calls[1]).toEqual(vi.mocked(server.post).mock.calls[0]);
});
it('asks for a fresh look when the order changed', async () => {
	render(Harness, { client });
	await fillStop();
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'PRESCRIPTION_REVISION_CONFLICT'));
	await button('Stop prescription').click();
	await expect.element(button('Close and review prescriptions')).toBeVisible();
});
async function refuseCancel() {
	render(Harness, { client });
	await button('Cancel prescription').click();
	await page.getByLabelText('Reason for cancellation').fill('Not needed');
	await page.getByRole('checkbox', { name: /no administrations/ }).click();
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'PRESCRIPTION_HAS_ADMINISTRATIONS'));
	await button('Cancel prescription').click();
	await expect
		.element(
			page.getByText(/A dose has already been given, so this prescription was not cancelled/)
		)
		.toBeVisible();
	await expect.element(button('Cancel prescription')).not.toBeInTheDocument();
}
it('points to Stop when a dose was already given', async () => {
	await refuseCancel();
	await expect.element(page.getByText(/Stop it instead\./)).toBeVisible();
	await fillStop();
	await expect.element(button('Stop prescription')).toBeEnabled();
	await expect.element(page.getByText(/A dose has already been given/)).not.toBeInTheDocument();
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: stopped('Rash after the second dose'), replayed: false } }
	});
	await button('Stop prescription').click();
	await expect.element(button('Done')).toBeVisible();
	await vi.waitFor(() => expect(client.isFetching()).toBe(0));
	await expect.element(page.getByRole('heading', { name: 'Prescription stopped' })).toBeVisible();
});
it('says who can help when the viewer cannot stop it', async () => {
	access.blocked = ['stop'];
	await refuseCancel();
	await expect.element(page.getByText(/Ask a colleague who can stop prescriptions/)).toBeVisible();
});
it('shows an error when the order cannot load', async () => {
	vi.mocked(server.get).mockRejectedValue(new Error('Read unavailable'));
	render(Harness, { client });
	await expect
		.element(page.getByRole('heading', { name: 'Couldn’t load prescribing information' }))
		.toBeVisible();
	await expect.element(button('Stop prescription')).not.toBeInTheDocument();
});
