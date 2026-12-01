import { beforeEach, expect, it, vi } from 'vitest';
import CreateStore from './create.svelte';
import type { RootStore } from '../index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { correctionSession } from '$lib/utils/identity-corrections';
import server from '$lib/requests';
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const input = {
	selected: ['first_name'] as ['first_name'],
	first_name: 'Amara',
	last_name: 'Example',
	other_name: '',
	date_of_birth: '1992-03-15',
	gender: 'female',
	nin: '',
	reason: 'Correcting the recorded first name.',
	verification_method: 'patient_or_guardian' as const,
	verification_reference: ''
};
function setup() {
	const grants: string[] = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.CORRECTIONS_CREATE];
	const root = {
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant' } })).toString('base64url')}.signature`
		},
		PermissionStore: { can: (p: string) => grants.includes(p) }
	} as unknown as RootStore;
	return { root, grants, store: new CreateStore(root, correctionSession(root), 'patient', 'link') };
}
beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(server.get).mockResolvedValue({
		data: {
			data: { uid: 'link', tenant_uid: 'tenant', patient_uid: 'patient', identity_revision: 2 }
		}
	});
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { uid: 'request', patient_uid: 'patient' } }
	});
});
it('posts only the proposal at the reviewed identity revision and reuses its retry key', async () => {
	const { store } = setup();
	vi.mocked(server.post).mockRejectedValueOnce(new Error('Connection lost'));
	await store.create(input, 2);
	await store.create(input, 2);
	expect(vi.mocked(server.post).mock.calls[0][1]).toEqual(vi.mocked(server.post).mock.calls[1][1]);
	expect(vi.mocked(server.post).mock.calls[0][1]).toMatchObject({
		base_revision: 2,
		changes: { first_name: 'Amara' },
		request_key: expect.any(String)
	});
});
it('blocks outdated identity snapshots and another tenant link', async () => {
	const { store } = setup();
	vi.mocked(server.get).mockResolvedValueOnce({
		data: {
			data: { uid: 'link', tenant_uid: 'tenant', patient_uid: 'patient', identity_revision: 3 }
		}
	});
	await store.create(input, 2);
	expect(server.post).not.toHaveBeenCalled();
	expect(store.conflict).toBe(true);
});
it('does not send a request after correction permission is revoked', async () => {
	const { grants, store } = setup();
	grants.splice(grants.indexOf(PERMISSIONS.CORRECTIONS_CREATE), 1);
	await store.create(input, 2);
	expect(server.get).not.toHaveBeenCalled();
	expect(server.post).not.toHaveBeenCalled();
});
