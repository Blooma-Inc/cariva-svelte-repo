import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateAdmission } from '$lib/requests/admissions';
import AdmissionEditorStore from './editor.svelte';

const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/admissions', () => ({ mutateAdmission: vi.fn() }));
vi.mock('$lib/utils/admissions', async (original) => ({
	...(await original<typeof import('$lib/utils/admissions')>()),
	admissionSession: () => access.session,
	canAccessAdmissions: () => access.allowed
}));
const context = { tenantUid: 'tenant-a', branchUid: 'branch-a', session: 'session-a' };
const editor = () => new AdmissionEditorStore({} as RootStore, context, 'admit');
const attempt = (): AdmissionAttempt => ({
	operation: 'admit',
	key: crypto.randomUUID(),
	payload: { patient_uid: 'patient-a' } as CreateAdmissionPayload
});
const refusal = (status: number, code: string) =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, message: 'Server text', status } }
	});
const saved = { uid: 'admission-a' } as AdmissionItem;

beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});

it.each([new AxiosError('Network Error'), refusal(503, '')])(
	'keeps an uncertain save and retries the same key and details',
	async (failure) => {
		const store = editor();
		vi.mocked(mutateAdmission).mockRejectedValueOnce(failure).mockResolvedValueOnce(saved);
		await store.submit(attempt());
		expect(store.pending).not.toBeNull();
		expect(store.locked).toBe(true);
		expect(store.error).toBe('');
		expect(await store.submit(attempt())).toEqual(saved);
		const [first, second] = vi.mocked(mutateAdmission).mock.calls;
		expect(second[1]).toEqual(first[1]);
		expect([first[3], second[3]]).toEqual([false, true]);
		expect(store.pending).toBeNull();
	}
);
it('keeps the form open for a refusal the user can fix', async () => {
	const store = editor();
	vi.mocked(mutateAdmission).mockRejectedValue(refusal(409, 'BED_OCCUPIED'));
	await store.submit(attempt());
	expect(store.code).toBe('BED_OCCUPIED');
	expect(store.locked).toBe(false);
	await store.submit(attempt());
	const [first, second] = vi.mocked(mutateAdmission).mock.calls;
	expect((second[1] as { key: string }).key).not.toBe((first[1] as { key: string }).key);
});
it('stops when the record changed', async () => {
	const store = editor();
	vi.mocked(mutateAdmission).mockRejectedValue(refusal(409, 'IDEMPOTENCY_KEY_REUSED'));
	await store.submit(attempt());
	expect(store.needsReload).toBe(true);
	await store.submit(attempt());
	expect(mutateAdmission).toHaveBeenCalledTimes(1);
});
it('sends one request at a time and nothing after the session changes', async () => {
	const store = editor();
	let finish: (item: AdmissionItem) => void = () => {};
	vi.mocked(mutateAdmission).mockImplementation(() => new Promise((resolve) => (finish = resolve)));
	const first = store.submit(attempt());
	await store.submit(attempt());
	expect(mutateAdmission).toHaveBeenCalledTimes(1);
	access.session = 'session-b';
	finish(saved);
	expect(await first).toBeNull();
	expect(store.pending).toBeNull();
	await store.submit(attempt());
	expect(mutateAdmission).toHaveBeenCalledTimes(1);
});
