import { beforeEach, expect, it, vi } from 'vitest';
import ReviewStore from './index.svelte';
import type { RootStore } from '../index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { correctionSession, canDecideCorrection } from '$lib/utils/identity-corrections';
import server from '$lib/requests';
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const record: IdentityCorrection = {
	uid: 'request',
	patient_uid: 'patient',
	revision: 1,
	base_revision: 2,
	current_identity_revision: 2,
	stale: false,
	status: 'pending',
	origin: 'tenant',
	changes: { first_name: 'Amara' },
	proposal_hash: 'a'.repeat(64),
	created_at: '2026-11-30T09:00:00Z',
	decided_at: null,
	demographic_review_ambiguous: false,
	demographic_candidate_uids: [],
	allowed_actions: ['approve', 'reject', 'cancel']
};
function token(user: object) {
	return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user })).toString('base64url')}.signature`;
}
function setup() {
	const grants: string[] = [PERMISSIONS.CORRECTIONS_READ, PERMISSIONS.CORRECTIONS_REVIEW];
	const root = {
		AuthStore: { accessToken: token({ uid: 'actor', scope: 'platform' }) },
		PermissionStore: { can: (p: string) => grants.includes(p) }
	} as unknown as RootStore;
	const action: CorrectionAction = 'approve';

	const session = correctionSession(root);
	return {
		root,
		grants,
		session,
		action,
		store: new ReviewStore(root, session, 'patient', 'request')
	};
}
beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(server.get).mockResolvedValue({ data: { data: structuredClone(record) } });
	vi.mocked(server.post).mockResolvedValue({ data: { data: { ...record, status: 'approved' } } });
});
it('uses fresh detail revision and hash and preserves a decision key for network retries', async () => {
	const { store, action } = setup();
	await store.load();
	vi.mocked(server.post).mockRejectedValueOnce(new Error('Connection lost'));
	await store.decide(action, 'Identity verified with the patient.', []);
	await store.decide(action, 'Identity verified with the patient.', []);
	expect(vi.mocked(server.post).mock.calls[0][1]).toEqual(vi.mocked(server.post).mock.calls[1][1]);
	expect(vi.mocked(server.post).mock.calls[0][1]).toMatchObject({
		expected_revision: 1,
		proposal_hash: record.proposal_hash,
		request_key: expect.any(String)
	});
	expect(store.record).toBeNull();
});
it('does not decide an altered proposal after the reviewer has read it', async () => {
	const { store, action } = setup();
	await store.load();
	vi.mocked(server.get).mockResolvedValueOnce({
		data: { data: { ...record, proposal_hash: 'b'.repeat(64), revision: 2 } }
	});
	await store.decide(action, 'Identity verified with the patient.', []);
	expect(server.post).not.toHaveBeenCalled();
	expect(store.conflict).toBe(true);
});
it('checks permissions and server allowed_actions before submitting', async () => {
	const { store, root, grants, action } = setup();
	await store.load();
	expect(canDecideCorrection(root, { ...record, allowed_actions: [] }, action)).toBe(false);
	grants.splice(grants.indexOf(PERMISSIONS.CORRECTIONS_READ), 1);
	await store.decide(action, 'Identity verified with the patient.', []);
	expect(server.post).not.toHaveBeenCalled();
});
it('clears protected detail and ignores late responses after disposal', async () => {
	const { store } = setup();
	await store.load();
	expect(store.record?.changes).toEqual(record.changes);
	store.dispose();
	expect(store.record).toBeNull();
	await store.load();
	expect(server.get).toHaveBeenCalledTimes(1);
});
it('ignores results if the signed-in actor changes during a protected fetch', async () => {
	const { root, store } = setup();
	vi.mocked(server.get).mockImplementationOnce(async () => {
		root.AuthStore.accessToken = '';
		return { data: { data: record } };
	});
	await store.load();
	expect(store.record).toBeNull();
});
it('blocks tenant tokens, stale approvals and unacknowledged patient candidates', async () => {
	const { root } = setup();
	expect(canDecideCorrection(root, { ...record, stale: true }, 'approve')).toBe(false);
	root.AuthStore.accessToken = token({
		uid: 'tenant-admin',
		scope: 'tenant',
		tenant_uid: 'tenant'
	});
	expect(correctionSession(root)).toBe('');
	const another = setup();
	await another.store.load();
	another.store.record = { ...record, demographic_candidate_uids: ['candidate'] };
	await another.store.decide('approve', 'Identity verified with the patient.', []);
	expect(server.post).not.toHaveBeenCalled();
});
it('requires renewed review when demographic candidates change', async () => {
	const { store } = setup();
	await store.load();
	vi.mocked(server.get).mockResolvedValueOnce({
		data: { data: { ...record, demographic_candidate_uids: ['new-candidate'] } }
	});
	await store.decide('approve', 'Identity verified with the patient.', []);
	expect(server.post).not.toHaveBeenCalled();
	expect(store.conflict).toBe(true);
});
