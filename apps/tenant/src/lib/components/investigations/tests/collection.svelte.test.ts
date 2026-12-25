import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './collection-harness.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import '../../../../routes/layout.css';

const state = vi.hoisted(() => ({ blocked: [] as string[] }));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: { currentTenant: { uid: 'tenant' }, toggleModals: vi.fn() },
		AuthStore: {
			sessionKey: 'viewer',
			accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant', branch_uid: 'branch' } }))}.signature`,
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
const scopes: InvestigationCollectionScope[] = [
	{ kind: 'laboratory', tenantUid: 'tenant', branchUid: 'branch' },
	{ kind: 'worklist', tenantUid: 'tenant', branchUid: 'branch' },
	{ kind: 'patient', tenantUid: 'tenant', patientUid: 'patient', linkUid: 'link' }
];
let client: QueryClient;
beforeEach(() => {
	vi.clearAllMocks();
	state.blocked = [];
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { items: [] }, meta: { total: 0 } }
	});
});
afterEach(() => client.clear());
it.each(scopes)('opens the $kind list with working filters', async (scope) => {
	render(Harness, { client, scope });
	await page.getByLabelText('Search investigations').fill('malaria');
	await expect.element(page.getByText('No matching investigations')).toBeVisible();
	await expect
		.poll(() => vi.mocked(server.get).mock.calls.at(-1)?.[1]?.params)
		.toMatchObject({ q: 'malaria' });
	await page.getByRole('button', { name: 'Clear filters' }).first().click();
	await expect.element(page.getByLabelText('Search investigations')).toHaveValue('');
});
it('shows an error that can be retried', async () => {
	vi.mocked(server.get).mockRejectedValueOnce(new Error('Unavailable'));
	render(Harness, { client, scope: scopes[0] });
	await expect.element(page.getByText('Couldn’t load investigations')).toBeVisible();
});
it('does not request the laboratory list when it is blocked', async () => {
	state.blocked = [PERMISSIONS.LABORATORY_READ];
	render(Harness, { client, scope: scopes[0] });
	await expect.element(page.getByText('Investigation history unavailable')).toBeVisible();
	expect(server.get).not.toHaveBeenCalled();
});
