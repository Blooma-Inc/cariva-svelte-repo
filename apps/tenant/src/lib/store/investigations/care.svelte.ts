import { isAxiosError } from 'axios';
import { ZodError } from 'zod';
import type { RootStore } from '$lib/store/index.svelte';
import {
	mutateInvestigationCare,
	type InvestigationCareReceipt
} from '$lib/requests/investigation-care';
import { canAccessInvestigations, investigationSession } from '$lib/utils/investigations';
import { InvestigationRefreshError } from '$lib/validators/investigations';
import { InvestigationInputError } from '$lib/validators/investigation-care';
import { parseError } from '$lib/utils/errorHandler';

export default class InvestigationCareStore {
	busy = $state(false);
	error = $state('');
	pending = $state<InvestigationCareAttempt | null>(null);
	needsReload = $state(false);
	invalidCollector = $state(false);
	saved = $state<InvestigationCareReceipt | null>(null);
	constructor(
		private root: RootStore,
		private context: InvestigationCareContext
	) {}
	get allowed() {
		return (
			this.context.session === investigationSession(this.root) &&
			canAccessInvestigations(this.root, this.context, 'detail')
		);
	}
	async submit(input?: InvestigationCareAttempt) {
		if (!this.allowed || this.busy || this.needsReload || this.saved) return null;
		const attempt = this.pending
			? structuredClone($state.snapshot(this.pending))
			: input
				? structuredClone(input)
				: null;
		if (!attempt) return null;
		this.pending = attempt;
		this.busy = true;
		this.error = '';
		this.invalidCollector = false;
		try {
			const receipt = await mutateInvestigationCare(this.context, attempt);
			if (!this.allowed) return null;
			this.saved = receipt;
			this.pending = null;
			return receipt;
		} catch (error) {
			if (this.allowed) {
				this.error =
					error instanceof ZodError
						? (error.issues[0]?.message ?? 'Check the entered values.')
						: parseError(error);
				const status = isAxiosError(error) ? error.response?.status : undefined;
				this.invalidCollector =
					isAxiosError(error) && error.response?.data?.code === 'INVALID_SPECIMEN_COLLECTOR';
				if (this.invalidCollector)
					this.error =
						'This person cannot be recorded as the collector at this branch. Choose someone else.';
				if (
					error instanceof InvestigationInputError ||
					error instanceof ZodError ||
					error instanceof InvestigationRefreshError ||
					(status && status >= 400 && status < 500)
				) {
					this.pending = null;
					this.needsReload =
						error instanceof InvestigationRefreshError ||
						(!!status && [401, 403, 404, 409].includes(status));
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
		this.invalidCollector = false;
	}
}
