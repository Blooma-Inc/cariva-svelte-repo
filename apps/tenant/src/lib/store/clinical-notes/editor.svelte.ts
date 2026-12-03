import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateClinicalNote } from '$lib/requests/clinical-notes';
import { canAccessNotes, noteSession } from '$lib/utils/clinical-notes';
import { parseError } from '$lib/utils/errorHandler';

export default class ClinicalNoteEditorStore {
	busy = $state(false);
	error = $state('');
	pending = $state<ClinicalNoteAttempt | null>(null);
	needsReload = $state(false);
	saved = $state<ClinicalNoteDetail | null>(null);

	constructor(
		private root: RootStore,
		private context: ClinicalNoteContext
	) {}

	get allowed() {
		return (
			this.context.session === noteSession(this.root) &&
			(canAccessNotes(this.root, this.context, 'read') ||
				canAccessNotes(this.root, this.context, 'create'))
		);
	}

	async submit(attempt?: ClinicalNoteAttempt) {
		if (!this.allowed || this.busy || this.needsReload) return null;
		const request = this.pending ?? (attempt ? structuredClone(attempt) : null);
		if (!request || (this.pending && !('key' in this.pending))) return null;
		this.pending = request;
		this.busy = true;
		this.error = '';
		try {
			const result = await mutateClinicalNote(this.context, request, this.context.session);
			if (!this.allowed) return null;
			this.saved = result;
			this.pending = null;
			return result;
		} catch (error) {
			if (this.allowed) {
				this.error = parseError(error);
				const status = isAxiosError(error) ? error.response?.status : undefined;
				if (status && status >= 400 && status < 500) {
					this.pending = null;
					this.needsReload = status === 409 || status === 403 || status === 404;
				} else if (!('key' in request)) this.needsReload = true;
			}
			return null;
		} finally {
			this.busy = false;
			if (!this.allowed) this.clear();
		}
	}

	reloaded(note: ClinicalNoteDetail) {
		if (!this.allowed || this.busy) return;
		this.saved = note;
		this.pending = null;
		this.needsReload = false;
		this.error = '';
	}

	clear() {
		this.saved = null;
		this.pending = null;
		this.error = '';
		this.needsReload = false;
	}
}
