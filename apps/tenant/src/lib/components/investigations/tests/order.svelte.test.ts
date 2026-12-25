import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './order-harness.svelte';
import server from '$lib/requests';
import { investigationSession } from '$lib/utils/investigations';
import { stores } from '$lib/store/index.svelte';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: {
			currentTenant: { uid: 'tenant' },
			isOpen: { INVESTIGATION_MODAL: true },
			investigationModal: {
				tenantUid: 'tenant',
				branchUid: 'branch',
				encounterUid: 'encounter',
				patientUid: 'patient',
				linkUid: 'link',
				patientName: 'Musa Garba',
				encounterNo: 'ENC/2026/000112',
				timezone: 'Africa/Lagos',
				session: '',
				mode: 'create'
			},
			toggleModals: vi.fn()
		},
		AuthStore: {
			sessionKey: 'viewer',
			accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant', branch_uid: 'branch' } }))}.signature`,
			user: {
				branch_assignments: [
					{ branch: { uid: 'branch', name: 'Main', is_active: true, timezone: 'Africa/Lagos' } }
				]
			}
		},
		PermissionStore: { can: () => true }
	}
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
let client: QueryClient;
beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	stores.AppStore.investigationModal!.session = investigationSession(stores);
	vi.mocked(server.get).mockImplementation(async (path) => ({
		data: {
			data: String(path).endsWith('/investigation-catalogue')
				? { items: [], ready: true }
				: { items: [], creation_eligibility: { can_create: true, reason: null } },
			meta: { total: 0 }
		}
	}));
});
afterEach(() => client.clear());
it('opens the order form and searches the test catalogue', async () => {
	render(Harness, { client });
	await page.getByLabelText('Search tests or panels').fill('malaria');
	await expect
		.poll(
			() =>
				vi
					.mocked(server.get)
					.mock.calls.filter(([path]) => String(path).endsWith('/investigation-catalogue'))
					.at(-1)?.[1]?.params
		)
		.toMatchObject({ q: 'malaria' });
});
