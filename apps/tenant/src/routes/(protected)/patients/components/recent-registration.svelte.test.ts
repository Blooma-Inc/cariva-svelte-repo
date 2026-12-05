import { expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './tests/patient-table-harness.svelte';
import server from '$lib/requests';

vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: { currentTenant: { uid: 'tenant' } },
		PermissionStore: { can: () => true }
	}
}));
vi.mock('$lib/utils/patient-registration', () => ({ patientSession: () => 'viewer' }));
vi.mock('../data/patient-columns', () => ({
	columns: [
		{
			id: 'name',
			header: 'Patient',
			accessorFn: (row: { patient: { first_name: string } }) => row.patient.first_name
		}
	]
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));

it('updates patient totals when the request completes and when the data refreshes', async () => {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	let complete: (value: unknown) => void = () => {};
	vi.mocked(server.get).mockImplementation(
		() =>
			new Promise((resolve) => {
				complete = resolve;
			})
	);
	const screen = render(Harness, { client });
	await expect.poll(() => vi.mocked(server.get).mock.calls.length).toBe(1);
	const response = (total: number) => ({
		data: {
			data: Array.from({ length: total }, (_, index) => ({
				tenant_uid: 'tenant',
				patient_uid: `patient-${index}`,
				patient: { uid: `patient-${index}`, first_name: ['Nneka', 'Tosin'][index] }
			})),
			meta: { total, page: 1, per_page: 30, total_pages: 1 },
			status: 'success',
			message: ''
		}
	});
	complete(response(1));
	await expect.element(page.getByText('1–1 of 1', { exact: true })).toBeVisible();
	void client.invalidateQueries();
	await expect.poll(() => vi.mocked(server.get).mock.calls.length).toBe(2);
	complete(response(2));
	await expect.element(page.getByText('1–2 of 2', { exact: true })).toBeVisible();
	await screen.unmount();
	client.clear();
});
