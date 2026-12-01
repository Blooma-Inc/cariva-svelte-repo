import { isAxiosError } from 'axios';
import type { RootStore } from '../index.svelte';
import server from '$lib/requests';
import { corrections } from '$lib/hooks/identity-corrections/fetch-key-factory';
import {
	correctionSession,
	canReadCorrections,
	canDecideCorrection,
	sameCorrection
} from '$lib/utils/identity-corrections';
export default class CorrectionReviewStore {
	record = $state<IdentityCorrection | null>(null);
	loading = $state(false);
	busy = $state(false);
	error = $state('');
	conflict = $state(false);
	private controller?: AbortController;
	private intent: { fingerprint: string; key: string } | null = null;
	constructor(
		private root: RootStore,
		private session: string,
		private patient: string,
		private request: string
	) {}
	private allowed() {
		return (
			!!this.session &&
			this.session === correctionSession(this.root) &&
			canReadCorrections(this.root)
		);
	}
	private async fetchDetail() {
		if (!this.allowed()) throw new Error('Correction request access changed.');
		const result = (
			await server.get<CarivaServerResp<IdentityCorrection>>(
				corrections.detail(this.patient, this.request),
				{ signal: this.controller?.signal }
			)
		).data.data;
		if (!this.allowed() || result.uid !== this.request || result.patient_uid !== this.patient)
			throw new Error('Correction detail does not match this request.');
		return result;
	}
	async load() {
		if (this.busy || this.loading || !this.allowed()) return;
		this.controller?.abort();
		this.controller = new AbortController();
		this.record = null;
		this.loading = true;
		this.error = '';
		this.conflict = false;
		try {
			this.record = await this.fetchDetail();
		} catch {
			if (this.allowed()) this.error = 'Unable to load the correction request. Please retry.';
		} finally {
			this.loading = false;
		}
	}
	async decide(action: CorrectionAction, reason: string, candidates: string[]) {
		const reviewed = this.record;
		if (
			this.busy ||
			this.conflict ||
			!this.allowed() ||
			!reviewed ||
			!canDecideCorrection(this.root, reviewed, action) ||
			reason.trim().length < 10 ||
			reason.trim().length > 2000
		)
			return;
		if (
			action === 'approve' &&
			(reviewed.demographic_candidate_uids ?? []).some((uid) => !candidates.includes(uid))
		) {
			this.error = 'Review and acknowledge every possible matching patient.';
			return;
		}
		this.busy = true;
		this.error = '';
		try {
			const fresh = await this.fetchDetail();
			if (!sameCorrection(reviewed, fresh) || !canDecideCorrection(this.root, fresh, action)) {
				this.conflict = true;
				this.error = 'This request changed. Reload and review it before making a decision.';
				return;
			}
			const payload = {
				expected_revision: reviewed.revision,
				proposal_hash: reviewed.proposal_hash,
				reason: reason.trim(),
				reviewed_candidate_uids: action === 'approve' ? candidates : []
			};
			const fingerprint = JSON.stringify([action, payload]);
			if (this.intent?.fingerprint !== fingerprint)
				this.intent = { fingerprint, key: crypto.randomUUID() };
			const result = (
				await server.post<CarivaServerResp<IdentityCorrection>>(
					`${corrections.detail(this.patient, this.request)}/${action}`,
					{ ...payload, request_key: this.intent.key }
				)
			).data.data;
			if (!this.allowed()) return;
			if (result.uid !== reviewed.uid || result.patient_uid !== reviewed.patient_uid)
				throw new Error('Correction response mismatch.');
			this.intent = null;
			this.record = null;
			return result;
		} catch (error) {
			if (this.allowed()) {
				this.conflict = isAxiosError(error) && error.response?.status === 409;
				this.error = this.conflict
					? 'This request or patient identity changed. Reload and review before trying again.'
					: 'The decision could not be confirmed. Retry the same decision or reload the request.';
			}
		} finally {
			this.busy = false;
		}
	}
	dispose() {
		this.controller?.abort();
		this.record = null;
		this.intent = null;
		this.error = '';
		this.session = '';
	}
}
