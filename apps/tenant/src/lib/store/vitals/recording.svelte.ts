import { isAxiosError } from 'axios';
import type { RootStore } from '$lib/store/index.svelte';
import { recordVitals } from '$lib/requests/vitals';
import { canAccessVitals, vitalsSession } from '$lib/utils/vitals';
import { parseError } from '$lib/utils/errorHandler';

export default class VitalsRecordingStore {
	busy = $state(false);
	error = $state('');
	pending = $state<{ payload: RecordVitalsPayload; key: string } | null>(null);
	receipt = $state<VitalsItem | null>(null);

	constructor(
		private root: RootStore,
		private scope: VitalsScope,
		private session: string
	) {}

	get allowed() {
		return (
			this.session === vitalsSession(this.root) && canAccessVitals(this.root, this.scope, 'create')
		);
	}

	async save(payload?: RecordVitalsPayload) {
		if (this.busy || this.receipt || !this.allowed || (!payload && !this.pending)) return null;
		this.error = '';
		this.busy = true;
		const attempt = this.pending ?? {
			payload: structuredClone(payload!),
			key: crypto.randomUUID()
		};
		this.pending = attempt;
		try {
			const response = await recordVitals(this.scope, attempt.payload, attempt.key, this.session);
			if (!this.allowed) return null;
			this.receipt = response.data;
			this.pending = null;
			return response.data;
		} catch (error) {
			if (this.allowed) {
				this.error = parseError(error);
				const status = isAxiosError(error) ? error.response?.status : undefined;
				if (status && status >= 400 && status < 500) this.pending = null;
			}
			return null;
		} finally {
			this.busy = false;
			if (!this.allowed) this.clear();
		}
	}

	clear() {
		this.pending = null;
		this.receipt = null;
		this.error = '';
	}
}
