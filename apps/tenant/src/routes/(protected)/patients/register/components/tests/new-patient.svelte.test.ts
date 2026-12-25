import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import { stores } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { AppModals } from '$lib/store/app/modal-types';
import '../../../../../layout.css';

const state = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: { currentTenant: { uid: 'tenant' }, toggleModals: vi.fn() },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant', branch_uid: 'branch' } }))}.signature`,
			user: {
				branch_assignments: [
					{
						revoked_at: null,
						branch: { uid: 'branch', name: 'Surulere', timezone: 'Africa/Lagos', is_active: true }
					}
				]
			}
		},
		PermissionStore: { can: (permission: string) => state.permissions.includes(permission) },
		PatientStore: {
			busy: false,
			error: '',
			conflict: false,
			clearError: vi.fn(),
			checkExistingPatients: vi.fn(),
			registerPatient: vi.fn()
		}
	}
}));
let client: QueryClient;
beforeEach(() => {
	vi.clearAllMocks();
	client = new QueryClient();
	state.permissions = [
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.PATIENTS_REGISTRY_SEARCH,
		PERMISSIONS.PATIENT_REGISTER,
		PERMISSIONS.ENCOUNTERS_CREATE
	];
	vi.mocked(stores.PatientStore.checkExistingPatients).mockResolvedValue({
		exists: false,
		confidence: null,
		candidates: []
	});
	vi.mocked(stores.PatientStore.registerPatient).mockResolvedValue({
		patient_uid: 'patient',
		patient_tenant_link_uid: 'link',
		patient_no: 'CAR/SRH/0513',
		outcome: 'created'
	});
});
afterEach(() => client.clear());
async function fillNames() {
	await page.getByLabelText('First name').fill('Halima');
	await page.getByLabelText('Last name').fill('Bello');
	await page.getByRole('button', { name: 'Gender' }).click();
	await page.getByRole('option', { name: 'Female', exact: true }).click();
}
async function fillDate(day: string, month: string, year: string) {
	for (const [name, value] of Object.entries({ day, month, year })) {
		await page.getByRole('spinbutton', { name }).click();
		await userEvent.keyboard(value);
	}
}
async function register() {
	await fillNames();
	await fillDate('12', '04', '1988');
	await page.getByRole('button', { name: 'Check for existing patient' }).click();
	await page.getByRole('button', { name: 'Register patient' }).click();
	await expect.element(page.getByText('CAR/SRH/0513')).toBeVisible();
}
it('offers Start visit for the new patient at the current branch', async () => {
	const onNavigate = vi.fn();
	render(Harness, { client, onNavigate });
	await register();
	await page.getByRole('button', { name: 'Start visit' }).click();
	expect(onNavigate).toHaveBeenCalledOnce();
	expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({
		name: AppModals.ENCOUNTER_FORM_MODAL,
		open: true,
		patient_uid: 'patient',
		branch_uid: 'branch',
		branch_name: 'Surulere'
	});
});
it('hides Start visit when starting visits is blocked for this user', async () => {
	state.permissions = state.permissions.filter((p) => p !== PERMISSIONS.ENCOUNTERS_CREATE);
	render(Harness, { client });
	await register();
	await expect.element(page.getByText('View patient')).toBeVisible();
	await expect.element(page.getByRole('button', { name: 'Start visit' })).not.toBeInTheDocument();
});
it('registers with an estimated age and never sends or shows a date', async () => {
	render(Harness, { client });
	await fillNames();
	await page.getByText('Estimate the age').click();
	await expect.element(page.getByRole('spinbutton')).not.toBeInTheDocument();
	await page.getByRole('button', { name: 'Check for existing patient' }).click();
	await expect
		.element(page.getByText('Enter a whole number, up to 120 years or 23 months.'))
		.toBeVisible();
	await page.getByLabelText('Estimated age').fill('45');
	await page.getByRole('button', { name: 'Check for existing patient' }).click();
	await expect
		.element(page.getByText(/Halima Bello · About 45 years\s+\(estimated\)/))
		.toBeVisible();
	const [bio] = vi.mocked(stores.PatientStore.checkExistingPatients).mock.calls[0];
	expect(bio).toMatchObject({ estimated_age: { value: 45, unit: 'years' } });
	expect(bio).not.toHaveProperty('date_of_birth');
	await page.getByRole('button', { name: 'Register patient' }).click();
	await expect.element(page.getByText('About 45 years · Female')).toBeVisible();
});
it('labels each match as exact or estimated and hides the stored placeholder date', async () => {
	const person = { first_name: 'Halima', last_name: 'Bello', other_name: null, gender: 'female' };
	const year = new Date().getFullYear() - 47;
	vi.mocked(stores.PatientStore.checkExistingPatients).mockResolvedValue({
		exists: true,
		confidence: 'possible',
		candidates: [
			{ ...person, uid: 'a', date_of_birth: `${year}-01-01`, birth_date_precision: 'estimated' },
			{ ...person, uid: 'b', date_of_birth: '1980-06-09', birth_date_precision: 'exact' }
		] as PatientSearchResultItem[]
	});
	render(Harness, { client });
	await fillNames();
	await fillDate('12', '04', '1981');
	await page.getByRole('button', { name: 'Check for existing patient' }).click();
	await expect.element(page.getByText('About 47 years (estimated) · female')).toBeVisible();
	await expect.element(page.getByText('9 Jun 1980 (exact) · female')).toBeVisible();
	await expect.element(page.getByText(/1 Jan/)).not.toBeInTheDocument();
	await expect
		.element(page.getByText('When an age is estimated, matches can be up to 5 years apart.'))
		.toBeVisible();
});
