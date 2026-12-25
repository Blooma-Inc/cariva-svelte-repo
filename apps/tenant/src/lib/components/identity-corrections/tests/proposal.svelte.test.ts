import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import server from '$lib/requests';
import { patients } from '$lib/hooks/patients/fetch-key-factory';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { appointments } from '$lib/hooks/appointments/fetch-key-factory';
import { PERMISSIONS } from '$lib/configs/permissions';
import '../../../../routes/layout.css';

const state = vi.hoisted(() => ({ blocked: [] as string[] }));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant', branch_uid: 'branch' } }))}.signature`,
			user: {
				branch_assignments: [
					{
						revoked_at: null,
						branch: { uid: 'branch', name: 'Main', timezone: 'UTC', is_active: true }
					}
				]
			}
		},
		PermissionStore: { can: (permission: string) => !state.blocked.includes(permission) }
	}
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const patient = {
	uid: 'link',
	tenant_uid: 'tenant',
	patient_uid: 'patient',
	identity_revision: 2,
	patient: {
		uid: 'patient',
		first_name: 'Msua',
		last_name: 'Garba',
		other_name: null,
		date_of_birth: '1988-04-12',
		birth_date_precision: 'exact',
		gender: 'male'
	}
} as unknown as LinkedTenantPatientDetails;
let client: QueryClient;
function answer(outcome?: string) {
	vi.mocked(server.post).mockResolvedValue({
		data: {
			data: {
				uid: 'request-1',
				patient_uid: 'patient',
				status: outcome === 'applied' ? 'approved' : 'pending',
				outcome
			}
		}
	});
}
async function submit() {
	render(Harness, { client, patient });
	await page.getByText('Correct First name').click();
	await page.getByLabelText('First name', { exact: true }).fill('Musa');
	await page.getByLabelText('Reason for correction').fill('The name was typed wrongly.');
	await page.getByRole('button', { name: /^(Save correction|Submit correction request)$/ }).click();
}
beforeEach(() => {
	vi.clearAllMocks();
	state.blocked = [];
	client = new QueryClient();
	vi.spyOn(client, 'invalidateQueries');
	vi.mocked(server.get).mockResolvedValue({ data: { data: patient } });
});
afterEach(() => client.clear());
it('says the details were updated and refreshes the patient when the correction is applied', async () => {
	answer('applied');
	await submit();
	await expect.element(page.getByRole('heading', { name: 'Details updated' })).toBeVisible();
	await expect.element(page.getByText(/needs review/)).not.toBeInTheDocument();
	for (const queryKey of [
		patients.all('tenant'),
		encounters.all('tenant', 'branch'),
		appointments.all('tenant', 'branch')
	])
		expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey });
});
it.each([
	['pending_review', []],
	['pending_review', [PERMISSIONS.CORRECTIONS_APPLY]],
	[undefined, []]
])('gives the same review message for %s with %j blocked', async (outcome, blocked) => {
	state.blocked = blocked;
	answer(outcome);
	await submit();
	await expect
		.element(page.getByRole('heading', { name: 'This change needs review before it appears' }))
		.toBeVisible();
	await expect
		.element(
			page.getByText('The patient record stays as it is until then. You can follow it in Requests.')
		)
		.toBeVisible();
	await expect
		.element(page.getByRole('link', { name: 'Open Requests' }))
		.toHaveAttribute('href', '/patients/requests');
	expect(client.invalidateQueries).not.toHaveBeenCalledWith({ queryKey: patients.all('tenant') });
});
it('does not link to Requests when the user cannot read them', async () => {
	state.blocked = [PERMISSIONS.CORRECTIONS_READ];
	answer('pending_review');
	await submit();
	await expect.element(page.getByText(/cannot view request history/)).toBeVisible();
	await expect.element(page.getByRole('link')).not.toBeInTheDocument();
});
it('names the action by permission', async () => {
	const screen = render(Harness, { client, patient });
	await expect.element(page.getByRole('button', { name: 'Save correction' })).toBeVisible();
	await screen.unmount();
	state.blocked = [PERMISSIONS.CORRECTIONS_APPLY];
	render(Harness, { client, patient });
	await expect
		.element(page.getByRole('button', { name: 'Submit correction request' }))
		.toBeVisible();
});
it('keeps the form and explains a stale patient record', async () => {
	vi.mocked(server.get).mockResolvedValue({ data: { data: { ...patient, identity_revision: 3 } } });
	await submit();
	await expect.element(page.getByRole('alert')).toHaveTextContent('The patient identity changed.');
	expect(server.post).not.toHaveBeenCalled();
});
it('leaves the date empty for an estimated patient and asks for the real one', async () => {
	const year = new Date().getFullYear() - 45;
	render(Harness, {
		client,
		patient: {
			...patient,
			patient: {
				...patient.patient,
				date_of_birth: `${year}-01-01`,
				birth_date_precision: 'estimated'
			}
		}
	});
	await page.getByText('Correct Date of birth').click();
	await expect
		.element(page.getByText('Recorded as an estimate: about 45 years. Enter the real date.'))
		.toBeVisible();
	await expect.element(page.getByText(String(year))).not.toBeInTheDocument();
});
