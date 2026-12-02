import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateClinicalNote } from '$lib/requests/clinical-notes';
import ClinicalNoteEditorStore from './editor.svelte';

const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests/clinical-notes', () => ({ mutateClinicalNote: vi.fn() }));
vi.mock('$lib/utils/clinical-notes', () => ({
	noteSession: () => access.session,
	canAccessNotes: () => access.allowed
}));
const context = { session: 'session-a' } as ClinicalNoteContext;
const note = { uid: 'note-a', version: 1, state: 'draft' } as ClinicalNoteDetail;
const create = (): ClinicalNoteAttempt => ({
	operation: 'create',
	key: crypto.randomUUID(),
	payload: { title: null, body: 'Review completed.' }
});
const store = () => new ClinicalNoteEditorStore({} as RootStore, context);
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});

it('retains exact create data and key after an unknown save outcome', async () => {
	const editor = store();
	vi.mocked(mutateClinicalNote)
		.mockRejectedValueOnce(new Error('Connection lost'))
		.mockResolvedValueOnce(note);
	const attempt = create();
	await editor.submit(attempt);
	attempt.payload = { title: null, body: 'Changed text.' };
	await editor.submit(create());
	expect(vi.mocked(mutateClinicalNote).mock.calls[1]).toEqual(
		vi.mocked(mutateClinicalNote).mock.calls[0]
	);
	expect(editor.saved).toEqual(note);
	expect(editor.pending).toBeNull();
});
it('retains an uncertain finalization key and its original expected revision', async () => {
	const editor = store();
	const attempt: ClinicalNoteAttempt = {
		operation: 'finalize',
		key: crypto.randomUUID(),
		note,
		payload: { expected_version: 1 }
	};
	vi.mocked(mutateClinicalNote)
		.mockRejectedValueOnce(new Error('Lost receipt'))
		.mockResolvedValueOnce({ ...note, state: 'final', version: 2 });
	await editor.submit(attempt);
	await editor.submit();
	expect(vi.mocked(mutateClinicalNote).mock.calls[1]).toEqual(
		vi.mocked(mutateClinicalNote).mock.calls[0]
	);
	expect(editor.saved?.state).toBe('final');
});
it('blocks blind retries of an uncertain revision-guarded edit until explicitly reloaded', async () => {
	const editor = store();
	vi.mocked(mutateClinicalNote).mockRejectedValue(new Error('Connection lost'));
	await editor.submit({
		operation: 'update',
		note,
		payload: { expected_version: 1, title: null, body: 'Updated text.' }
	});
	expect(editor.needsReload).toBe(true);
	await editor.submit();
	expect(mutateClinicalNote).toHaveBeenCalledTimes(1);
	editor.reloaded({ ...note, version: 2 });
	expect(editor.needsReload).toBe(false);
	expect(editor.pending).toBeNull();
	expect(editor.saved?.version).toBe(2);
});
it('requires an explicit reload after a revision conflict without changing saved state', async () => {
	const editor = store();
	editor.saved = note;
	const error = new AxiosError('Conflict');
	error.response = {
		status: 409,
		data: { message: 'The note has changed.' }
	} as AxiosError['response'];
	vi.mocked(mutateClinicalNote).mockRejectedValue(error);
	await editor.submit({
		operation: 'update',
		note,
		payload: { expected_version: 1, title: null, body: 'Changed text.' }
	});
	expect(editor.saved).toEqual(note);
	expect(editor.pending).toBeNull();
	expect(editor.needsReload).toBe(true);
	expect(editor.error).toBe('The note has changed.');
});
it('clears clinical content and ignores a late receipt after session loss', async () => {
	const editor = store();
	vi.mocked(mutateClinicalNote).mockImplementation(async () => {
		access.session = 'session-b';
		return note;
	});
	expect(await editor.submit(create())).toBeNull();
	expect(editor.saved).toBeNull();
	expect(editor.pending).toBeNull();
});
it('allows editing a definitively rejected create with a new retry key', async () => {
	const editor = store();
	const error = new AxiosError('Invalid');
	error.response = { status: 422, data: { message: 'Invalid text.' } } as AxiosError['response'];
	vi.mocked(mutateClinicalNote).mockRejectedValueOnce(error).mockResolvedValueOnce(note);
	await editor.submit(create());
	expect(editor.pending).toBeNull();
	expect(editor.needsReload).toBe(false);
	await editor.submit(create());
	expect(vi.mocked(mutateClinicalNote).mock.calls[1][1]).not.toEqual(
		vi.mocked(mutateClinicalNote).mock.calls[0][1]
	);
});
