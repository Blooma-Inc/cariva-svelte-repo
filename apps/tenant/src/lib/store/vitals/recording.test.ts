import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { recordVitals } from '$lib/requests/vitals';
import VitalsRecordingStore from './recording.svelte';

const access = vi.hoisted(() => ({ session: 'session-a', allowed: true }));
vi.mock('$lib/requests/vitals', () => ({ recordVitals: vi.fn() }));
vi.mock('$lib/utils/vitals', () => ({
	vitalsSession: () => access.session,
	canAccessVitals: () => access.allowed
}));

const scope: VitalsScope = {
	tenantUid: 'tenant-a',
	branchUid: 'branch-a',
	encounterUid: 'encounter-a',
	patientUid: 'patient-a'
};
const payload = { measured_at: '2026-12-02T00:15:00+01:00', temperature_c: '37.20' };
const receipt = { uid: 'reading-a' } as VitalsItem;
const create = () => new VitalsRecordingStore({} as RootStore, scope, access.session);

beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { session: 'session-a', allowed: true });
});
it('retains the exact request and retry key after an uncertain save, including when the input changes', async () => {
	const store = create();
	vi.mocked(recordVitals)
		.mockRejectedValueOnce(new Error('Lost response'))
		.mockResolvedValueOnce({ data: receipt, meta: null, status: 'success', message: '' });
	await store.save(payload);
	expect(store.pending).not.toBeNull();
	const first = vi.mocked(recordVitals).mock.calls[0];
	await store.save({ ...payload, temperature_c: '38' });
	expect(vi.mocked(recordVitals).mock.calls[1]).toEqual(first);
	expect(store.receipt).toEqual(receipt);
	expect(store.pending).toBeNull();
});
it('allows correcting a definitively rejected submission with a fresh retry key', async () => {
	const store = create();
	const error = new AxiosError('Invalid reading');
	error.response = {
		status: 400,
		data: { message: 'Measurement time is invalid.' }
	} as AxiosError['response'];
	vi.mocked(recordVitals)
		.mockRejectedValueOnce(error)
		.mockResolvedValueOnce({ data: receipt, meta: null, status: 'success', message: '' });
	await store.save(payload);
	expect(store.pending).toBeNull();
	expect(store.error).toBe('Measurement time is invalid.');
	await store.save({ ...payload, temperature_c: '38' });
	expect(vi.mocked(recordVitals).mock.calls[1][2]).not.toBe(
		vi.mocked(recordVitals).mock.calls[0][2]
	);
});
it('discards a late receipt when the session changes', async () => {
	const store = create();
	vi.mocked(recordVitals).mockImplementation(async () => {
		access.session = 'session-b';
		return { data: receipt, meta: null, status: 'success', message: '' };
	});
	expect(await store.save(payload)).toBeNull();
	expect(store.receipt).toBeNull();
	expect(store.pending).toBeNull();
	expect(store.busy).toBe(false);
});
it('does not submit without current create access or resubmit an acknowledged receipt', async () => {
	const store = create();
	access.allowed = false;
	expect(await store.save(payload)).toBeNull();
	expect(recordVitals).not.toHaveBeenCalled();
	access.allowed = true;
	store.receipt = receipt;
	expect(await store.save(payload)).toBeNull();
	expect(recordVitals).not.toHaveBeenCalled();
});
