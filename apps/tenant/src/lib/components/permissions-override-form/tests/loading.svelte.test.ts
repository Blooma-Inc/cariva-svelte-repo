import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Harness from './harness.svelte';
import server from '$lib/requests';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AuthStore: { sessionKey: 'test-session', user: { uid: 'actor' } },
		PermissionStore: { canAll: () => true, can: () => true }
	}
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), patch: vi.fn(), put: vi.fn() } }));

const permission = {
	uid: 'permission',
	code: 'patients.read',
	name: 'View patients',
	module: 'patients',
	action: 'read',
	description: '',
	is_enabled: true
};
const role = {
	uid: 'role',
	code: 'nurse',
	name: 'Nurse',
	description: '',
	scope: 'tenant',
	is_system: true,
	is_enabled: true
};
const responses: Record<string, unknown> = {
	'/staff/person': {
		uid: 'person',
		first_name: 'Test',
		last_name: 'Staff',
		role,
		branch_assignments: []
	},
	'/permissions/catalog': [permission],
	'/permissions/users/person/access': {
		user_uid: 'person',
		revision: 'a'.repeat(64),
		role,
		overrides: [],
		permissions: [
			{ permission, is_granted: true, role_uid: 'role', override_uid: null, source: 'role' }
		],
		effective_permissions: ['patients.read'],
		branch_uids: []
	},
	'/role': [role]
};
let client: QueryClient;
let pending: Map<string, (response: unknown) => void>;
beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	pending = new Map();
	vi.mocked(server.get).mockReset();
	vi.mocked(server.get).mockImplementation(
		(path) =>
			new Promise((resolve) => {
				pending.set(String(path), resolve);
			})
	);
});
afterEach(() => client.clear());
function complete(path: string) {
	pending.get(path)?.({
		data: { data: responses[path], message: '', status: 'success', meta: null }
	});
}

it('leaves the loading skeleton when the last of four successful requests completes', async () => {
	const screen = render(Harness, { client });
	await expect.element(page.getByLabelText('Loading permission editor')).toBeVisible();
	await expect.poll(() => pending.size).toBe(4);
	complete('/permissions/catalog');
	complete('/permissions/users/person/access');
	complete('/role');
	await expect
		.poll(
			() =>
				client
					.getQueryCache()
					.getAll()
					.filter((query) => query.state.status === 'success').length
		)
		.toBe(3);
	complete('/staff/person');
	await expect
		.element(page.getByRole('button', { name: 'Change role', exact: true }))
		.toBeVisible();
	await expect.element(page.getByLabelText('Loading permission editor')).not.toBeInTheDocument();
	await screen.unmount();
	render(Harness, { client });
	await expect
		.element(page.getByRole('button', { name: 'Change role', exact: true }))
		.toBeVisible();
	expect(server.get).toHaveBeenCalledTimes(4);
});
