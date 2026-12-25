import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import '../../../../routes/layout.css';

const uid = (n: number) => `8186b124-f8f4-41df-90c8-f8260d039f0${n}`;
const state = vi.hoisted(() => ({ blocked: [] as string[] }));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			sessionKey: 'viewer',
			accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ user: { uid: '8186b124-f8f4-41df-90c8-f8260d039f01', tenant_uid: 'tenant', branch_uid: 'branch' } }))}.signature`,
			user: {
				branch_assignments: [
					{ branch: { uid: 'branch', name: 'Main', is_active: true, timezone: 'Africa/Lagos' } }
				]
			}
		},
		PermissionStore: { can: (permission: string) => !state.blocked.includes(permission) }
	}
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));
const order = {
	uid: uid(2),
	tenant_uid: 'tenant',
	revision: 3,
	status: 'accepted',
	source_branch_uid: 'branch',
	source_branch_timezone: 'Africa/Lagos',
	source_encounter_uid: 'encounter',
	patient: { uid: 'patient' },
	patient_tenant_link_uid: 'link',
	specimen: null,
	test: {
		definition: {
			specimen_required: true,
			specimen_types: [{ code: 'blood', display: 'Blood' }],
			components: []
		}
	},
	allowed_actions: ['collect']
} as unknown as InvestigationOrderItem;
const context = {
	tenantUid: 'tenant',
	branchUid: 'branch',
	encounterUid: 'encounter',
	patientUid: 'patient',
	linkUid: 'link',
	orderUid: uid(2),
	session: 'viewer'
} as InvestigationCareContext;
const staff = [
	{ uid: uid(1), display_name: 'Abiola Adesina' },
	{ uid: uid(3), display_name: 'Ngozi Eze' }
];
let client: QueryClient;
const onSave = vi.fn();
function people(data: unknown[]) {
	return { data: { data, meta: { total: data.length, page: 1, per_page: 10, total_pages: 1 } } };
}
function open() {
	return render(Harness, {
		client,
		form: {
			context,
			action: 'collect',
			order,
			locked: false,
			onSave,
			onCancel: vi.fn(),
			onDirty: vi.fn()
		}
	});
}
async function fillSpecimen() {
	await page.getByRole('button', { name: 'Specimen type' }).click();
	await page.getByRole('option', { name: 'Blood' }).click();
	for (const [name, value] of Object.entries({
		day: '24',
		month: '12',
		year: '2025',
		hour: '09',
		minute: '30'
	})) {
		await page.getByRole('spinbutton', { name }).click();
		await userEvent.keyboard(value);
	}
}
const save = () => page.getByRole('button', { name: 'Record specimen' }).click();
beforeEach(() => {
	vi.clearAllMocks();
	state.blocked = [];
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	vi.mocked(server.get).mockResolvedValue(people(staff));
});
afterEach(() => client.clear());
it('asks who collected the specimen before saving', async () => {
	open();
	await fillSpecimen();
	await save();
	await expect.element(page.getByText('Choose who collected the specimen.')).toBeVisible();
	expect(onSave).not.toHaveBeenCalled();
	expect(server.get).not.toHaveBeenCalled();
});
it('records the signed-in user without a collector', async () => {
	open();
	await fillSpecimen();
	await page.getByText('I collected it').click();
	await save();
	await expect.poll(() => onSave.mock.calls.length).toBe(1);
	expect(onSave.mock.calls[0][0]).toMatchObject({ collected_by_self: true, expected_revision: 3 });
	expect(onSave.mock.calls[0][0]).not.toHaveProperty('collector_uid');
});
it('requires and sends the staff member who collected it', async () => {
	open();
	await fillSpecimen();
	await page.getByText('Someone else collected it').click();
	await save();
	await expect.element(page.getByText('Select the staff member who collected it.')).toBeVisible();
	await page.getByRole('combobox', { name: 'Collected by' }).click();
	await expect.element(page.getByRole('option', { name: 'Ngozi Eze' })).toBeVisible();
	await expect
		.element(page.getByRole('option', { name: 'Abiola Adesina' }))
		.not.toBeInTheDocument();
	await page.getByRole('option', { name: 'Ngozi Eze' }).click();
	await save();
	await expect.poll(() => onSave.mock.calls.length).toBe(1);
	expect(onSave.mock.calls[0][0]).toMatchObject({
		collected_by_self: false,
		collector_uid: uid(3)
	});
	expect(vi.mocked(server.get).mock.calls[0][0]).toBe('/investigations/branch/branch/collectors');
});
it('drops the chosen person when the answer changes back', async () => {
	open();
	await fillSpecimen();
	await page.getByText('Someone else collected it').click();
	await page.getByRole('combobox', { name: 'Collected by' }).click();
	await page.getByRole('option', { name: 'Ngozi Eze' }).click();
	await page.getByText('I collected it').click();
	await save();
	await expect.poll(() => onSave.mock.calls.length).toBe(1);
	expect(onSave.mock.calls[0][0]).not.toHaveProperty('collector_uid');
});
it('shows loading, then an empty branch', async () => {
	let finish: (value: unknown) => void = () => {};
	vi.mocked(server.get).mockImplementation(() => new Promise((resolve) => (finish = resolve)));
	open();
	await page.getByText('Someone else collected it').click();
	await page.getByRole('combobox', { name: 'Collected by' }).click();
	await expect.element(page.getByText('Loading options…')).toBeVisible();
	finish(people([]));
	await expect.element(page.getByText('No other staff are assigned to this branch.')).toBeVisible();
});
it('offers a retry when staff cannot be loaded', async () => {
	vi.mocked(server.get).mockRejectedValueOnce(new Error('Staff list unavailable'));
	open();
	await page.getByText('Someone else collected it').click();
	await page.getByRole('combobox', { name: 'Collected by' }).click();
	await expect.element(page.getByRole('alert')).toHaveTextContent('Staff list unavailable');
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(page.getByRole('option', { name: 'Ngozi Eze' })).toBeVisible();
});
it('does not request staff when laboratory processing is blocked', async () => {
	state.blocked = [PERMISSIONS.LABORATORY_PROCESS];
	open();
	await page.getByText('Someone else collected it').click();
	await expect.element(page.getByRole('combobox', { name: 'Collected by' })).toBeVisible();
	expect(server.get).not.toHaveBeenCalled();
});
