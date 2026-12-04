import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateAllergy } from '$lib/requests/allergies';
import AllergyEditorStore from './editor.svelte';
const access = vi.hoisted(() => ({ allowed: true, session: 'session' }));
vi.mock('$lib/utils/allergies', () => ({
	allergySession: () => access.session,
	canWriteAllergies: () => access.allowed
}));
vi.mock('$lib/requests/allergies', () => ({
	mutateAllergy: vi.fn(),
	allergyPayload: (a: AllergyAttempt) => a.payload
}));
function editor(mode: AllergyOperation) {
	return new AllergyEditorStore({} as RootStore, { mode, session: 'session' } as AllergyContext);
}
function attempt(operation: AllergyOperation): AllergyAttempt {
	if (operation === 'create')
		return {
			operation,
			key: crypto.randomUUID(),
			payload: {
				substance: 'Amoxicillin',
				category: 'medication',
				clinical_status: 'active',
				verification_status: 'unconfirmed',
				criticality: 'unable-to-assess',
				expected_list_revision: 0
			}
		};
	if (operation === 'review')
		return {
			operation,
			key: crypto.randomUUID(),
			payload: { finding: 'unable_to_ascertain', expected_list_revision: 0 }
		};
	const item = { uid: 'risk', revision: 1 } as AllergyItem;
	return operation === 'update'
		? {
				operation,
				item,
				payload: { expected_revision: 1, expected_list_revision: 0, notes: 'Reviewed' }
			}
		: {
				operation,
				item,
				payload: { expected_revision: 1, expected_list_revision: 0, reason: 'Wrong record' }
			};
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session' });
});
it.each(['create', 'review'] as const)(
	'retries an uncertain %s with the exact saved payload and key',
	async (operation) => {
		const store = editor(operation);
		vi.mocked(mutateAllergy)
			.mockRejectedValueOnce(new Error('Offline'))
			.mockResolvedValueOnce({} as AllergyMutationResult);
		const original = attempt(operation);
		await store.submit(original);
		original.payload.expected_list_revision = 99;
		await store.submit(attempt(operation));
		expect(vi.mocked(mutateAllergy).mock.calls[1]).toEqual(vi.mocked(mutateAllergy).mock.calls[0]);
		expect(store.pending).toBeNull();
	}
);
it.each(['update', 'entered_in_error'] as const)(
	'requires review after an uncertain %s',
	async (operation) => {
		const store = editor(operation);
		vi.mocked(mutateAllergy).mockRejectedValue(new Error('Offline'));
		await store.submit(attempt(operation));
		expect(store.needsReload).toBe(true);
		await store.submit();
		expect(mutateAllergy).toHaveBeenCalledOnce();
	}
);
it('keeps revision conflicts visible and prevents blind overwrite', async () => {
	const store = editor('create');
	vi.mocked(mutateAllergy).mockRejectedValue(
		new AxiosError('Changed', '409', undefined, undefined, {
			status: 409,
			data: { message: 'Allergy list changed.' }
		} as never)
	);
	await store.submit(attempt('create'));
	expect(store.error).toBe('Allergy list changed.');
	expect(store.needsReload).toBe(true);
	expect(store.pending).toBeNull();
	await store.submit(attempt('create'));
	expect(mutateAllergy).toHaveBeenCalledOnce();
});
it('blocks duplicate clicks and drops late saved state after session replacement', async () => {
	const store = editor('create');
	let finish!: (value: AllergyMutationResult) => void;
	vi.mocked(mutateAllergy).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const pending = store.submit(attempt('create'));
	await store.submit(attempt('create'));
	expect(mutateAllergy).toHaveBeenCalledOnce();
	access.session = 'new';
	finish({} as AllergyMutationResult);
	await pending;
	expect(store.saved).toBeNull();
	expect(store.pending).toBeNull();
});
