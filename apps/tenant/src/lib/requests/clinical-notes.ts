import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { clinicalNotes } from '$lib/hooks/clinical-notes/fetch-key-factory';
import {
	canAccessNotes,
	canActOnNote,
	matchesNote,
	noteActor,
	noteSession
} from '$lib/utils/clinical-notes';
import { ClinicalNoteSchema, NoteReasonSchema } from '$lib/validators/clinical-notes';
import server from './index';

export async function mutateClinicalNote(
	scope: ClinicalNoteScope,
	attempt: ClinicalNoteAttempt,
	session: string
) {
	const context = { ...scope };
	const allowed = () =>
		session === noteSession(stores) &&
		canAccessNotes(stores, context, attempt.operation) &&
		(attempt.operation === 'create' ||
			canActOnNote(stores, context, attempt.note, attempt.operation));
	if (!allowed()) throw new Error('Your clinical-note access or session changed.');
	if ('key' in attempt && !z.uuid().safeParse(attempt.key).success)
		throw new Error('A valid note retry key is required.');
	if (attempt.operation === 'create' || attempt.operation === 'update')
		ClinicalNoteSchema.parse({ ...attempt.payload, title: attempt.payload.title ?? '' });
	if (attempt.operation !== 'create')
		z.number().int().min(1).parse(attempt.payload.expected_version);
	if (attempt.operation === 'discard') NoteReasonSchema.parse(attempt.payload);
	const meta = clinicalNotes.read(
		context,
		attempt.operation === 'create' ? 'list' : 'detail',
		{},
		attempt.operation === 'create' ? '' : attempt.note.uid
	);
	const path =
		meta.path +
		(attempt.operation === 'finalize' || attempt.operation === 'discard'
			? `/${attempt.operation}`
			: '');
	const response = (
		attempt.operation === 'update'
			? await server.patch<CarivaServerResp<ClinicalNoteDetail>>(path, attempt.payload)
			: await server.post<CarivaServerResp<ClinicalNoteDetail>>(
					path,
					attempt.payload,
					'key' in attempt ? { headers: { 'Idempotency-Key': attempt.key } } : undefined
				)
	).data;
	if (
		!allowed() ||
		!matchesNote(response.data, context) ||
		typeof response.data.body !== 'string' ||
		response.data.author_uid !== noteActor(stores) ||
		response.data.state !==
			(attempt.operation === 'finalize'
				? 'final'
				: attempt.operation === 'discard'
					? 'discarded'
					: 'draft') ||
		(attempt.operation !== 'create' && response.data.uid !== attempt.note.uid)
	)
		throw new Error('Clinical note receipt does not match this authorized encounter session.');
	return response.data;
}
