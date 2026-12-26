import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutatePrescription } from '$lib/requests/prescriptions';
import PrescriptionEditorStore from './editor.svelte';
const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/prescriptions', () => ({ mutatePrescription: vi.fn() }));
vi.mock('$lib/utils/prescriptions', async (original) => ({
	...(await original<typeof import('$lib/utils/prescriptions')>()),
	prescriptionSession: () => access.session,
	canAccessPrescriptions: () => access.allowed
}));
const context = { session: 'session-a', mode: 'create' } as PrescriptionContext;
const receipt = { items: [{ uid: 'order-a' }], replayed: true } as PrescriptionReceipt;
const store = () => new PrescriptionEditorStore({} as RootStore, context);
const attempt = (operation: 'create' | PrescriptionAction): PrescriptionAttempt =>
	operation === 'create'
		? {
				operation,
				key: crypto.randomUUID(),
				payload: {
					allergy_read_token: 'original-token',
					allergy_acknowledged: true,
					items: [{ medication_uid: 'product-a' }, { medication_uid: 'product-b' }]
				} as PrescriptionBatchPayload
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
const refuse = (status: number, data: object) =>
	vi
		.mocked(mutatePrescription)
		.mockRejectedValueOnce(
			new AxiosError('Refused', String(status), undefined, undefined, { status, data } as never)
		);
it.each(['PRESCRIPTION_ALLERGIES_CHANGED', 'PRESCRIPTION_ALLERGY_READ_REQUIRED'])(
	'keeps the list and asks for a fresh check on %s',
	async (code) => {
		const editor = store();
		refuse(409, { code });
		await editor.submit(attempt('create'));
		expect(editor).toMatchObject({ needsAllergyCheck: true, needsReload: false, pending: null });
		vi.mocked(mutatePrescription).mockResolvedValueOnce(receipt);
		expect(await editor.submit(attempt('create'))).toEqual(receipt);
		expect(editor.needsAllergyCheck).toBe(false);
	}
);
it('marks one refused drug and allows another save', async () => {
	const editor = store();
	refuse(409, { code: 'MEDICATION_CATALOGUE_CHANGED', details: { index: 1 } });
	await editor.submit(attempt('create'));
	expect(editor.lineProblem?.index).toBe(1);
	expect(editor).toMatchObject({ needsReload: false, pending: null });
	expect(editor.error).toContain('marked medication');
	refuse(400, { code: 'VALIDATION_ERROR' });
	await editor.submit(attempt('create'));
	expect(editor.lineProblem?.index).toBeNull();
	expect(editor.error).toContain('Check each one');
});
it('still closes the editor when the encounter closed', async () => {
	const editor = store();
	refuse(409, { code: 'PRESCRIPTION_ENCOUNTER_CLOSED', message: 'Closed' });
	await editor.submit(attempt('create'));
	expect(editor.needsReload).toBe(true);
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
	let finish!: (result: PrescriptionReceipt) => void;
	vi.mocked(mutatePrescription).mockImplementation(
		() => new Promise((resolve) => (finish = resolve))
	);
	const first = editor.submit(attempt('create'));
	expect(await editor.submit(attempt('create'))).toBeNull();
	finish(receipt);
	await first;
	expect(mutatePrescription).toHaveBeenCalledTimes(1);
});
