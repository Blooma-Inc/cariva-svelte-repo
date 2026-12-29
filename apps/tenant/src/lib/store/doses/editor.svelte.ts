import type { RootStore } from '$lib/store/index.svelte';
import { mutateDose } from '$lib/requests/doses';
import {
	doseError,
	doseErrorCode,
	doseErrorKind,
	doseNextAllowed,
	doseSession
} from '$lib/utils/doses';

export default class DoseEditorStore {
	busy = $state(false);
	error = $state('');
	code = $state('');
	nextAllowed = $state('');
	pending = $state<DoseAttempt | null>(null);
	needsReload = $state(false);
	constructor(
		private root: RootStore,
		private context: DoseScope & { session: string },
		private permitted: () => boolean
	) {}
	get allowed() {
		return this.context.session === doseSession(this.root) && this.permitted();
	}
	get locked() {
		return this.busy || !!this.pending || this.needsReload;
	}
	async submit(attempt?: DoseAttempt) {
		if (!this.allowed || this.busy || this.needsReload) return null;
		const request = this.pending ?? (attempt ? structuredClone(attempt) : null);
		if (!request) return null;
		this.pending = request;
		this.busy = true;
		this.error = '';
		this.code = '';
		this.nextAllowed = '';
		try {
			const result = await mutateDose(this.context, request, this.context.session);
			if (!this.allowed) return null;
			this.pending = null;
			return result;
		} catch (error) {
			if (!this.allowed) return null;
			const kind = doseErrorKind(error);
			if (kind !== 'uncertain') {
				this.pending = null;
				this.error = doseError(error);
				this.code = doseErrorCode(error);
				this.nextAllowed = doseNextAllowed(error);
				this.needsReload = kind === 'stale';
			}
			return null;
		} finally {
			this.busy = false;
			if (!this.allowed) this.clear();
		}
	}
	clear() {
		this.pending = null;
		this.error = '';
		this.code = '';
		this.nextAllowed = '';
		this.needsReload = false;
	}
}
