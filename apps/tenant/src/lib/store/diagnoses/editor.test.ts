import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateDiagnosis } from '$lib/requests/diagnoses';
import DiagnosisEditorStore from './editor.svelte';
const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/diagnoses', () => ({ mutateDiagnosis: vi.fn() }));
vi.mock('$lib/utils/diagnoses', () => ({
	diagnosisSession: () => access.session,
	canAccessDiagnoses: () => access.allowed
}));
const context = { session: 'session-a', mode: 'create' } as DiagnosisContext;
const diagnosis = { uid: 'diagnosis-a', revision: 1, relationship_revision: 2 } as DiagnosisItem;
const create = (): DiagnosisAttempt => ({
	operation: 'create',
	key: crypto.randomUUID(),
	payload: {
		code_uid: crypto.randomUUID(),
		code_version: '2026-01',
		clinical_status: 'active',
		verification_status: 'provisional'
	}
});
const store = () => new DiagnosisEditorStore({} as RootStore, context);
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});
it('retries an unknown create using the exact original key, code and statuses', async () => {
	const editor = store();
	vi.mocked(mutateDiagnosis)
		.mockRejectedValueOnce(new Error('Connection lost'))
		.mockResolvedValueOnce(diagnosis);
	const attempt = create();
	await editor.submit(attempt);
	if (attempt.operation === 'create') attempt.payload.code_version = 'changed';
	await editor.submit(create());
	expect(vi.mocked(mutateDiagnosis).mock.calls[1]).toEqual(
		vi.mocked(mutateDiagnosis).mock.calls[0]
	);
	expect(editor.saved).toEqual(diagnosis);
	expect(editor.pending).toBeNull();
});
it.each(['update', 'entered_in_error'] as const)(
	'requires review instead of replaying an uncertain %s',
	async (operation) => {
		const editor = store();
		vi.mocked(mutateDiagnosis).mockRejectedValue(new Error('Connection lost'));
		const revisions = { expected_revision: 1, expected_relationship_revision: 2 };
		await editor.submit(
			operation === 'update'
				? { operation, diagnosis, payload: { ...revisions, clinical_status: 'resolved' } }
				: { operation, diagnosis, payload: { ...revisions, reason: 'Wrong entry' } }
		);
		expect(editor.needsReload).toBe(true);
		await editor.submit();
		expect(mutateDiagnosis).toHaveBeenCalledTimes(1);
	}
);
it('keeps a revision conflict visible without changing saved state or replaying', async () => {
	const editor = store();
	vi.mocked(mutateDiagnosis).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, {
			status: 409,
			data: { message: 'Diagnosis changed. Reload before saving.' }
		} as never)
	);
	await editor.submit(create());
	expect(editor.error).toBe('Diagnosis changed. Reload before saving.');
	expect(editor.needsReload).toBe(true);
	expect(editor.pending).toBeNull();
	await editor.submit(create());
	expect(mutateDiagnosis).toHaveBeenCalledTimes(1);
});
it('discards a late receipt after session access changes', async () => {
	const editor = store();
	vi.mocked(mutateDiagnosis).mockImplementation(async () => {
		access.session = 'different-session';
		return diagnosis;
	});
	expect(await editor.submit(create())).toBeNull();
	expect(editor.saved).toBeNull();
	expect(editor.pending).toBeNull();
});
it('prevents concurrent submissions', async () => {
	const editor = store();
	let finish!: (value: DiagnosisItem) => void;
	vi.mocked(mutateDiagnosis).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const pending = editor.submit(create());
	expect(await editor.submit(create())).toBeNull();
	finish(diagnosis);
	await pending;
	expect(mutateDiagnosis).toHaveBeenCalledTimes(1);
});
