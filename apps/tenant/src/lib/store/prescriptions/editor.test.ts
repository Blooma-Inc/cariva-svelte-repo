import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutatePrescription } from '$lib/requests/prescriptions';
import PrescriptionEditorStore from './editor.svelte';
const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/prescriptions', () => ({ mutatePrescription: vi.fn() }));
vi.mock('$lib/utils/prescriptions', () => ({
	prescriptionSession: () => access.session,
	canAccessPrescriptions: () => access.allowed,
	doseGivenCode: 'PRESCRIPTION_HAS_ADMINISTRATIONS',
	prescriptionErrorCode: (error: AxiosError<{ code?: string }>) => error.response?.data.code ?? '',
	prescriptionError: (error: AxiosError<{ message: string }>) =>
		error.response?.data.message ?? error.message
}));
const context = { session: 'session-a', mode: 'create' } as PrescriptionContext;
const receipt = { item: { uid: 'order-a' }, replayed: true } as PrescriptionResult;
const store = () => new PrescriptionEditorStore({} as RootStore, context);
const attempt = (operation: 'create' | PrescriptionAction): PrescriptionAttempt =>
	operation === 'create'
		? {
				operation,
				key: crypto.randomUUID(),
				payload: {
					medication_uid: 'product-a',
					allergy_read_token: 'original-token',
					allergy_acknowledged: true
				} as PrescriptionPayload
			}
		: {
				operation,
				key: crypto.randomUUID(),
				item: { uid: 'order-a' } as PrescriptionItem,
				payload: {
					reason: 'Recorded against the wrong visit',
					expected_revision: 1,
					...(operation === 'cancel' ? { no_administrations_occurred: true } : {})
				}
			};
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});
it.each(['create', 'cancel', 'stop', 'entered_in_error'] as const)(
	'retries uncertain %s with its exact original key and payload',
	async (operation) => {
		const editor = store();
		vi.mocked(mutatePrescription)
			.mockRejectedValueOnce(new Error('Connection lost'))
			.mockResolvedValueOnce(receipt);
		const first = attempt(operation);
		await editor.submit(first);
		first.key = crypto.randomUUID();
		await editor.submit(attempt(operation));
		expect(vi.mocked(mutatePrescription).mock.calls[1]).toEqual(
			vi.mocked(mutatePrescription).mock.calls[0]
		);
		expect(editor.saved).toEqual(receipt);
		expect(editor.pending).toBeNull();
	}
);
it('requires renewed review after an allergy/revision conflict', async () => {
	const editor = store();
	vi.mocked(mutatePrescription).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, {
			status: 409,
			data: { message: 'Allergies changed. Review again.' }
		} as never)
	);
	await editor.submit(attempt('create'));
	expect(editor.error).toBe('Allergies changed. Review again.');
	expect(editor.needsReload).toBe(true);
	expect(editor.pending).toBeNull();
	await editor.submit(attempt('create'));
	expect(mutatePrescription).toHaveBeenCalledTimes(1);
});
it.each([
	['cancel', true, false],
	['stop', false, true]
] as const)('treats a given dose during %s as its own case', async (operation, given, reload) => {
	const editor = store();
	vi.mocked(mutatePrescription).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, {
			status: 409,
			data: { code: 'PRESCRIPTION_HAS_ADMINISTRATIONS', message: 'Doses were given.' }
		} as never)
	);
	await editor.submit(attempt(operation));
	expect(editor.doseGiven).toBe(given);
	expect(editor.needsReload).toBe(reload);
	expect(editor.pending).toBeNull();
});
it('discards late receipts after an access/session change', async () => {
	const editor = store();
	vi.mocked(mutatePrescription).mockImplementation(async () => {
		access.session = 'other';
		return receipt;
	});
	expect(await editor.submit(attempt('create'))).toBeNull();
	expect(editor.saved).toBeNull();
	expect(editor.pending).toBeNull();
});
it('prevents concurrent submissions', async () => {
	const editor = store();
	let finish!: (result: PrescriptionResult) => void;
	vi.mocked(mutatePrescription).mockImplementation(
		() => new Promise((resolve) => (finish = resolve))
	);
	const first = editor.submit(attempt('create'));
	expect(await editor.submit(attempt('create'))).toBeNull();
	finish(receipt);
	await first;
	expect(mutatePrescription).toHaveBeenCalledTimes(1);
});
