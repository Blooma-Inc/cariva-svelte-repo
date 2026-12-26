import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { mutatePrescription } from '$lib/requests/prescriptions';
import {
	canAccessPrescriptions,
	doseGivenCode,
	needsAllergyCheck,
	prescriptionError,
	prescriptionErrorCode,
	prescriptionLineProblem,
	prescriptionSession
} from '$lib/utils/prescriptions';
export default class PrescriptionEditorStore {
	busy = $state(false);
	error = $state('');
	pending = $state<PrescriptionAttempt | null>(null);
	needsReload = $state(false);
	doseGiven = $state(false);
	needsAllergyCheck = $state(false);
	lineProblem = $state.raw<PrescriptionLineProblem | null>(null);
	saved = $state<PrescriptionReceipt | null>(null);
	constructor(
		private root: RootStore,
		private context: PrescriptionContext
	) {}
	get allowed() {
		return (
			this.context.session === prescriptionSession(this.root) &&
			canAccessPrescriptions(
				this.root,
				this.context,
				this.context.mode === 'view' ? 'read' : this.context.mode
			)
		);
	}
	async submit(attempt?: PrescriptionAttempt) {
		if (!this.allowed || this.busy || this.needsReload) return null;
		const request = this.pending ?? (attempt ? structuredClone(attempt) : null);
		if (!request) return null;
		this.pending = request;
		this.busy = true;
		this.error = '';
		this.needsAllergyCheck = false;
		this.lineProblem = null;
		try {
			const result = await mutatePrescription(this.context, request, this.context.session);
			if (!this.allowed) return null;
			this.saved = result;
			this.pending = null;
			return result;
		} catch (error) {
			if (this.allowed) {
				this.error = prescriptionError(error);
				const status = isAxiosError(error) ? error.response?.status : undefined;
				if (status && status >= 400 && status < 500 && ![408, 429].includes(status)) {
					this.pending = null;
					this.doseGiven =
						request.operation === 'cancel' && prescriptionErrorCode(error) === doseGivenCode;
					if (request.operation === 'create') {
						this.needsAllergyCheck = needsAllergyCheck(error);
						this.lineProblem = prescriptionLineProblem(error, request.payload.items.length);
						if (this.lineProblem)
							this.error =
								this.lineProblem.index === null
									? 'Nothing was saved. One of the medications was not accepted. Check each one, then save again.'
									: 'Nothing was saved. Edit or remove the marked medication, then save again.';
					}
					this.needsReload =
						!this.doseGiven &&
						!this.needsAllergyCheck &&
						!this.lineProblem &&
						[403, 404, 409].includes(status);
				}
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
		this.doseGiven = false;
		this.needsAllergyCheck = false;
		this.lineProblem = null;
	}
}
