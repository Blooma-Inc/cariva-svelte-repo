import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateDiagnosis } from '$lib/requests/diagnoses';
import { canAccessDiagnoses, diagnosisSession } from '$lib/utils/diagnoses';
import { parseError } from '$lib/utils/errorHandler';
export default class DiagnosisEditorStore {
	busy = $state(false);
	error = $state('');
	pending = $state<DiagnosisAttempt | null>(null);
	needsReload = $state(false);
	saved = $state<DiagnosisItem | null>(null);
	constructor(
		private root: RootStore,
		private context: DiagnosisContext
	) {}
	get allowed() {
		return (
			this.context.session === diagnosisSession(this.root) &&
			canAccessDiagnoses(this.root, this.context, this.context.mode)
		);
	}
	async submit(attempt?: DiagnosisAttempt) {
		if (!this.allowed || this.busy || this.needsReload) return null;
		const request = this.pending ?? (attempt ? structuredClone(attempt) : null);
		if (!request || (this.pending && request.operation !== 'create')) return null;
		this.pending = request;
		this.busy = true;
		this.error = '';
		try {
			const result = await mutateDiagnosis(this.context, request, this.context.session);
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
					this.needsReload = [403, 404, 409].includes(status);
				} else if (request.operation !== 'create') this.needsReload = true;
			}
			return null;
		} finally {
			this.busy = false;
			if (!this.allowed) this.clear();
		}
	}
	clear() {
		this.saved = null;
		this.pending = null;
		this.error = '';
		this.needsReload = false;
	}
}
