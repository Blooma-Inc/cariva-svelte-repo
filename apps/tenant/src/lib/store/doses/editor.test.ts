import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateDose } from '$lib/requests/doses';
import DoseEditorStore from './editor.svelte';

const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/doses', () => ({ mutateDose: vi.fn() }));
vi.mock('$lib/utils/doses', async (original) => ({
	...(await original<typeof import('$lib/utils/doses')>()),
	doseSession: () => access.session
}));
const context = { tenantUid: 'tenant-a', branchUid: 'branch-a', session: 'session-a' };
const editor = () => new DoseEditorStore({} as RootStore, context, () => access.allowed);
const attempt = () =>
	({
		operation: 'record',
		key: crypto.randomUUID(),
		encounterUid: 'stay-a',
		prescriptionUid: 'order-a',
		payload: { outcome: 'given' }
	}) as DoseAttempt;
const refusal = (status: number, code: string) =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, message: 'Server text', status } }
	});
const saved = { uid: 'record-a' } as DoseRecord;

beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});

it.each([
	new AxiosError('Network Error'),
	refusal(503, ''),
	new Error('The saved entry could not be checked.')
])('keeps an unconfirmed dose and retries the same key and details', async (failure) => {
	const store = editor();
	vi.mocked(mutateDose).mockRejectedValueOnce(failure).mockResolvedValueOnce(saved);
	await store.submit(attempt());
	expect(store.locked).toBe(true);
	expect(store.error).toBe('');
	expect(await store.submit(attempt())).toEqual(saved);
	const [first, second] = vi.mocked(mutateDose).mock.calls;
	expect(second[1]).toEqual(first[1]);
	expect(store.pending).toBeNull();
});
it('lets the user fix a refused dose under a new key', async () => {
	const store = editor();
	vi.mocked(mutateDose).mockRejectedValue(refusal(409, 'ADMINISTRATION_TOO_SOON'));
	await store.submit(attempt());
	expect(store.code).toBe('ADMINISTRATION_TOO_SOON');
	expect(store.locked).toBe(false);
	await store.submit(attempt());
	const [first, second] = vi.mocked(mutateDose).mock.calls;
	expect(second[1].key).not.toBe(first[1].key);
});
it('stops when the order changed', async () => {
	const store = editor();
	vi.mocked(mutateDose).mockRejectedValue(refusal(409, 'PRESCRIPTION_REVISION_CONFLICT'));
	await store.submit(attempt());
	expect(store.needsReload).toBe(true);
	await store.submit(attempt());
	expect(mutateDose).toHaveBeenCalledTimes(1);
});
it('sends one request at a time and nothing after the session or permission changes', async () => {
	const store = editor();
	let finish: (item: DoseRecord) => void = () => {};
	vi.mocked(mutateDose).mockImplementation(() => new Promise((resolve) => (finish = resolve)));
	const first = store.submit(attempt());
	await store.submit(attempt());
	expect(mutateDose).toHaveBeenCalledTimes(1);
	access.session = 'session-b';
	finish(saved);
	expect(await first).toBeNull();
	Object.assign(access, { session: 'session-a', allowed: false });
	await store.submit(attempt());
	expect(mutateDose).toHaveBeenCalledTimes(1);
});
