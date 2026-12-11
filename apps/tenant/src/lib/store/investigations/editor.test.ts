import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateInvestigation } from '$lib/requests/investigations';
import InvestigationEditorStore from './editor.svelte';
import { InvestigationRefreshError } from '$lib/validators/investigations';

const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/investigations', () => ({ mutateInvestigation: vi.fn() }));
vi.mock('$lib/utils/investigations', () => ({
	investigationSession: () => access.session,
	canAccessInvestigations: () => access.allowed
}));
const saved = {
	item: { uid: 'order-a', revision: 2 },
	replayed: false
} as InvestigationOrderResult;
function attempt(operation: 'create' | 'cancel'): InvestigationAttempt {
	return operation === 'create'
		? ({
				operation,
				key: crypto.randomUUID(),
				payload: { indication: 'Original' },
				catalogue: {},
				eligibility: {}
			} as InvestigationAttempt)
		: ({
				operation,
				key: crypto.randomUUID(),
				payload: { expected_revision: 1, reason: 'Original' },
				order: {}
			} as InvestigationAttempt);
}
function store(mode: 'create' | 'cancel') {
	return new InvestigationEditorStore(
		{} as RootStore,
		{ session: 'session-a', mode } as InvestigationContext
	);
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});
it('requires refresh for a locally stale offering without retaining an impossible retry', async () => {
	const editor = store('create');
	vi.mocked(mutateInvestigation).mockRejectedValue(
		new InvestigationRefreshError('Offering changed.')
	);
	await editor.submit(attempt('create'));
	expect(editor.pending).toBeNull();
	expect(editor.needsReload).toBe(true);
	await editor.submit();
	expect(mutateInvestigation).toHaveBeenCalledTimes(1);
});
it.each(['create', 'cancel'] as const)(
	'retries uncertain %s with the exact original key and payload',
	async (operation) => {
		const editor = store(operation);
		vi.mocked(mutateInvestigation)
			.mockRejectedValueOnce(new Error('Connection lost'))
			.mockResolvedValueOnce(saved);
		const first = attempt(operation);
		const original = structuredClone(first);
		await editor.submit(first);
		if (first.operation === 'create') first.payload.indication = 'Changed';
		else first.payload.reason = 'Changed';
		await editor.submit(attempt(operation));
		expect(vi.mocked(mutateInvestigation).mock.calls[1]).toEqual([
			expect.anything(),
			original,
			'session-a',
			true
		]);
		expect(editor.saved).toEqual(saved);
		expect(editor.pending).toBeNull();
		await editor.submit(attempt(operation));
		expect(mutateInvestigation).toHaveBeenCalledTimes(2);
	}
);
it.each([403, 404, 409])('requires refresh after HTTP %s without retrying', async (status) => {
	const editor = store('cancel');
	vi.mocked(mutateInvestigation).mockRejectedValue(
		new AxiosError('Conflict', String(status), undefined, undefined, {
			status,
			data: { message: 'Refresh order.' }
		} as never)
	);
	await editor.submit(attempt('cancel'));
	expect(editor.needsReload).toBe(true);
	expect(editor.error).toBe('Refresh order.');
	expect(editor.pending).toBeNull();
	await editor.submit(attempt('cancel'));
	expect(mutateInvestigation).toHaveBeenCalledTimes(1);
});
it('clears late receipts after access changes', async () => {
	const editor = store('create');
	vi.mocked(mutateInvestigation).mockImplementation(async () => {
		access.session = 'other';
		return saved;
	});
	expect(await editor.submit(attempt('create'))).toBeNull();
	expect(editor.saved).toBeNull();
	expect(editor.pending).toBeNull();
});
it('prevents concurrent submissions and operation switching', async () => {
	const editor = store('create');
	let finish!: (value: InvestigationOrderResult) => void;
	vi.mocked(mutateInvestigation).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	expect(await editor.submit(attempt('cancel'))).toBeNull();
	const pending = editor.submit(attempt('create'));
	expect(await editor.submit(attempt('create'))).toBeNull();
	finish(saved);
	await pending;
	expect(mutateInvestigation).toHaveBeenCalledTimes(1);
});
