import type { RootStore } from '$lib/store/index.svelte';
import { mutateAdmission } from '$lib/requests/admissions';
import {
	admissionError,
	admissionErrorCode,
	admissionErrorKind,
	admissionSession,
	canAccessAdmissions,
	type AdmissionOperation
} from '$lib/utils/admissions';

export default class AdmissionEditorStore {
	busy = $state(false);
	error = $state('');
	code = $state('');
	pending = $state<AdmissionAttempt | null>(null);
	needsReload = $state(false);
	constructor(
		private root: RootStore,
		private context: AdmissionScope & { session: string },
		private operation: AdmissionOperation
	) {}
	get allowed() {
		return (
			this.context.session === admissionSession(this.root) &&
			canAccessAdmissions(this.root, this.context, this.operation)
		);
	}
	get locked() {
		return this.busy || !!this.pending || this.needsReload;
	}
	async submit(attempt?: AdmissionAttempt) {
		if (!this.allowed || this.busy || this.needsReload) return null;
		const retrying = !!this.pending;
		const request = this.pending ?? (attempt ? structuredClone(attempt) : null);
		if (!request) return null;
		this.pending = request;
		this.busy = true;
		this.error = '';
		this.code = '';
		try {
			const result = await mutateAdmission(this.context, request, this.context.session, retrying);
			if (!this.allowed) return null;
			this.pending = null;
			return result;
		} catch (error) {
			if (!this.allowed) return null;
			const kind = admissionErrorKind(error);
			if (kind !== 'uncertain') {
				this.pending = null;
				this.error = admissionError(error);
				this.code = admissionErrorCode(error);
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
		this.needsReload = false;
	}
}
