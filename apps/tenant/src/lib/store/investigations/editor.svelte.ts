import { isAxiosError } from 'axios';
import { ZodError } from 'zod';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateInvestigation } from '$lib/requests/investigations';
import { canAccessInvestigations, investigationSession } from '$lib/utils/investigations';
import { parseError } from '$lib/utils/errorHandler';
import { InvestigationRefreshError } from '$lib/validators/investigations';

export default class InvestigationEditorStore {
	busy = $state(false);
	error = $state('');
	pending = $state<InvestigationAttempt | null>(null);
	needsReload = $state(false);
	saved = $state<InvestigationOrderResult | null>(null);

	constructor(
		private root: RootStore,
		private context: InvestigationContext
	) {}

	get allowed() {
		return (
			this.context.session === investigationSession(this.root) &&
			canAccessInvestigations(this.root, this.context, this.context.mode)
		);
	}

	async submit(attempt?: InvestigationAttempt) {
		if (!this.allowed || this.busy || this.needsReload || this.saved) return null;
		const replay = !!this.pending;
		const request = this.pending
			? structuredClone($state.snapshot(this.pending))
			: attempt
				? structuredClone(attempt)
				: null;
		if (!request || request.operation !== this.context.mode) return null;
		this.pending = request;
		this.busy = true;
		this.error = '';
		try {
			const result = await mutateInvestigation(this.context, request, this.context.session, replay);
			if (!this.allowed) return null;
			this.saved = result;
			this.pending = null;
			return result;
		} catch (error) {
			if (this.allowed) {
				this.error = parseError(error);
				if (error instanceof ZodError || error instanceof InvestigationRefreshError) {
					this.pending = null;
					this.needsReload = error instanceof InvestigationRefreshError;
				}
				const status = isAxiosError(error) ? error.response?.status : undefined;
				if (status && status >= 400 && status < 500) {
					this.pending = null;
					this.needsReload = [401, 403, 404, 409].includes(status);
				}
			}
			return null;
		} finally {
			this.busy = false;
			if (!this.allowed) this.clear();
		}
	}

	clear() {
		this.pending = null;
		this.saved = null;
		this.error = '';
		this.needsReload = false;
	}
}
