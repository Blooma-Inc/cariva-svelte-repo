import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import {
	canAccessNotes,
	matchesNote,
	noteActor,
	noteSession,
	sameNoteScope
} from '$lib/utils/clinical-notes';
import { clinicalNotes } from './fetch-key-factory';

export function useClinicalNotes<K extends keyof ClinicalNoteReads>(
	scope: () => ClinicalNoteScope,
	kind: K,
	params: () => object = () => ({}),
	noteUid: () => string = () => '',
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = noteSession(stores);
		const uid = noteUid();
		const meta = clinicalNotes.read(context, kind, { ...params() }, uid);
		const allowed = () =>
			enabled() &&
			sameNoteScope(context, scope()) &&
			session === noteSession(stores) &&
			canAccessNotes(stores, context, kind === 'eligibility' ? 'create' : 'read') &&
			(kind !== 'detail' || (!!uid && uid === noteUid()));
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: kind === 'eligibility' ? 0 : 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your clinical-note access or session changed.');
				const response = (
					await server.get<CarivaServerResp<ClinicalNoteReads[K], OffsetPagination | null>>(
						meta.path,
						{ params: meta.params, signal }
					)
				).data;
				const rows =
					kind === 'list'
						? (response.data as ClinicalNoteSummary[])
						: kind === 'detail'
							? [response.data as ClinicalNoteDetail]
							: [];
				if (
					!allowed() ||
					!Array.isArray(rows) ||
					rows.some(
						(row) =>
							!matchesNote(row, context) ||
							(kind === 'detail' &&
								(row.uid !== uid || typeof (row as ClinicalNoteDetail).body !== 'string')) ||
							(row.state !== 'final' && row.author_uid !== noteActor(stores)) ||
							(kind === 'list' && row.state === 'discarded')
					)
				)
					throw new Error('Clinical notes do not match this authorized encounter session.');
				return response;
			}
		};
	});
}
