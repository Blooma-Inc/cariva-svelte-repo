import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import server from '$lib/requests';
import { patients } from '$lib/hooks/patients/fetch-key-factory';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant' } }))}.signature`
		},
		PermissionStore: { can: () => true }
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
	await page.getByRole('button', { name: 'Submit correction request' }).click();
}
beforeEach(() => {
	vi.clearAllMocks();
	client = new QueryClient();
	vi.spyOn(client, 'invalidateQueries');
	vi.mocked(server.get).mockResolvedValue({ data: { data: patient } });
});
afterEach(() => client.clear());
it('says the details were updated and refreshes the patient when the correction is applied', async () => {
	answer('applied');
	await submit();
	await expect.element(page.getByRole('heading', { name: 'Details updated' })).toBeVisible();
	await expect.element(page.getByText('Request submitted')).not.toBeInTheDocument();
	expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey: patients.all('tenant') });
});
it.each(['pending_review', undefined])(
	'keeps the review message when the outcome is %s',
	async (outcome) => {
		answer(outcome);
		await submit();
		await expect.element(page.getByRole('heading', { name: 'Request submitted' })).toBeVisible();
		expect(client.invalidateQueries).not.toHaveBeenCalledWith({
			queryKey: patients.all('tenant')
		});
	}
);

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
