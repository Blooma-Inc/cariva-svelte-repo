import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutateAllergy, allergyPayload } from '$lib/requests/allergies';
import { allergySession, canWriteAllergies } from '$lib/utils/allergies';
import { parseError } from '$lib/utils/errorHandler';
export default class AllergyEditorStore {
	busy = $state(false);
	error = $state('');
	pending = $state<AllergyAttempt | null>(null);
	needsReload = $state(false);
	saved = $state<AllergyMutationResult | null>(null);
	constructor(
		private root: RootStore,
		private context: AllergyContext
	) {}
	get allowed() {
		return (
			this.context.session === allergySession(this.root) &&
			canWriteAllergies(this.root, this.context, this.context.mode)
		);
	}
	async submit(attempt: AllergyAttempt | undefined = undefined) {
		if (!this.allowed || this.busy || this.needsReload) return null;
		const request = this.pending ?? (attempt ? structuredClone(attempt) : null);
		if (!request || request.operation !== this.context.mode) return null;
		try {
			allergyPayload(request);
		} catch (error) {
			this.error = parseError(error);
			return null;
		}
		this.pending = request;
		this.busy = true;
		this.error = '';
		try {
			const result = await mutateAllergy(this.context, request, this.context.session);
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
				} else if (!('key' in request)) this.needsReload = true;
			}
			return null;
		} finally {
			this.busy = false;
			if (!this.allowed) this.clear();
		}
	}
	clear() {
		this.error = '';
		this.pending = null;
		this.saved = null;
		this.needsReload = false;
	}
}
