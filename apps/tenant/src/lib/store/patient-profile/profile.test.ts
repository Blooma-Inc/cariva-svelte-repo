import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import ProfileStore from './index.svelte';
import type { RootStore } from '../index.svelte';
import server from '$lib/requests';
import { profileEditSession } from '$lib/utils/patient-profile-edit';
import { PERMISSIONS } from '$lib/configs/permissions';
vi.mock('$lib/requests', () => ({ default: { patch: vi.fn() } }));
const result = { patient_uid: 'patient', patient_tenant_link_uid: 'link', revision: 2 };
const patch = {
	expected_revision: 1,
	operations: [
		{
			operation: 'update' as const,
			section: 'contacts' as const,
			record_uid: 'contact',
			values: { email: 'person@example.test' }
		}
	]
};
function setup() {
	const grants: string[] = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.PATIENTS_PROFILE_UPDATE];
	const root = {
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant' } })).toString('base64url')}.signature`
		},
		PermissionStore: {
			can: (p: string) => grants.includes(p),
			canAll: (permissions: string[]) => permissions.every((p) => grants.includes(p))
		}
	} as unknown as RootStore;
	return { root, grants, store: new ProfileStore(root), session: profileEditSession(root) };
}
beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(server.patch).mockResolvedValue({ data: { data: result } });
});
it('requires both permissions and the captured session before writing', async () => {
	const { root, grants, store, session } = setup();
	grants.splice(grants.indexOf(PERMISSIONS.PATIENTS_PROFILE_UPDATE), 1);
	await store.save('patient', 'link', session, patch);
	expect(server.patch).not.toHaveBeenCalled();
	grants.push(PERMISSIONS.PATIENTS_PROFILE_UPDATE);
	root.AppStore.currentTenant.uid = 'other';
	await store.save('patient', 'link', session, patch);
	expect(server.patch).not.toHaveBeenCalled();
});
it('retains UUID request keys across uncertain retries and preserves exact record operations', async () => {
	const { store, session } = setup();
	vi.mocked(server.patch).mockRejectedValueOnce(new Error('Connection lost'));
	await store.save('patient', 'link', session, patch);
	expect(await store.save('patient', 'link', session, patch)).toEqual(result);
	const calls = vi.mocked(server.patch).mock.calls;
	expect(calls[0][0]).toBe('/patients/patient/profile');
	expect(calls[0][1]).toEqual({ ...patch, request_key: expect.any(String) });
	expect(calls[0][1]).toEqual(calls[1][1]);
});
it('blocks repeat submissions after a revision conflict until a reload is acknowledged', async () => {
	const { store, session } = setup();
	const error = new AxiosError('Conflict');
	error.response = {
		status: 409,
		data: {},
		headers: {},
		config: {} as never,
		statusText: 'Conflict'
	};
	vi.mocked(server.patch).mockRejectedValueOnce(error);
	await store.save('patient', 'link', session, patch);
	expect(store.conflict).toBe(true);
	await store.save('patient', 'link', session, patch);
	expect(server.patch).toHaveBeenCalledTimes(1);
	store.resetError();
	await store.save('patient', 'link', session, { ...patch, expected_revision: 2 });
	expect(server.patch).toHaveBeenCalledTimes(2);
});
it('discards a late response after the actor or tenant changes', async () => {
	const { root, store, session } = setup();
	vi.mocked(server.patch).mockImplementationOnce(async () => {
		root.AppStore.currentTenant.uid = 'other';
		return { data: { data: result } };
	});
	expect(await store.save('patient', 'link', session, patch)).toBeUndefined();
});
it('does not accept a response for a different tenant link', async () => {
	const { store, session } = setup();
	vi.mocked(server.patch).mockResolvedValueOnce({
		data: { data: { ...result, patient_tenant_link_uid: 'other' } }
	});
	expect(await store.save('patient', 'link', session, patch)).toBeUndefined();
	expect(store.error).toContain('does not match');
});
