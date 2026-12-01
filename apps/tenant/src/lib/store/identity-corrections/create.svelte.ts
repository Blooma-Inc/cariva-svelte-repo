import { isAxiosError } from 'axios';
import type { RootStore } from '../index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { PATIENTS } from '$lib/constants/api';
import { corrections } from '$lib/hooks/identity-corrections/fetch-key-factory';
import { correctionSession } from '$lib/utils/identity-corrections';
import { proposedIdentity, type IdentityProposal } from '$lib/utils/identity-proposal';
import server from '$lib/requests';
export default class CorrectionCreateStore {
	busy = $state(false);
	error = $state('');
	conflict = $state(false);
	private intent: { fingerprint: string; key: string } | null = null;
	constructor(
		private root: RootStore,
		private session: string,
		private patient: string,
		private link: string
	) {}
	private allowed() {
		return (
			!!this.session &&
			this.session === correctionSession(this.root) &&
			this.root.PermissionStore.can(PERMISSIONS.CORRECTIONS_CREATE)
		);
	}
	async create(input: IdentityProposal, revision: number) {
		if (
			this.busy ||
			this.conflict ||
			!this.allowed() ||
			!Number.isInteger(revision) ||
			revision < 1
		)
			return;
		this.busy = true;
		this.error = '';
		try {
			const changes = proposedIdentity(input);
			const payload = {
				base_revision: revision,
				changes,
				reason: input.reason.trim(),
				verification_method: input.verification_method,
				verification_reference: input.verification_reference.trim() || null
			};
			const fingerprint = JSON.stringify(payload);
			if (this.intent?.fingerprint !== fingerprint)
				this.intent = { fingerprint, key: crypto.randomUUID() };
			const fresh = (
				await server.get<CarivaServerResp<LinkedTenantPatientDetails>>(
					PATIENTS.SINGLE.replace(':uid', this.patient)
				)
			).data.data;
			if (!this.allowed()) return;
			if (
				fresh.patient_uid !== this.patient ||
				fresh.uid !== this.link ||
				fresh.tenant_uid !== this.root.AppStore.currentTenant.uid ||
				fresh.identity_revision !== revision
			) {
				this.conflict = true;
				this.error =
					'The patient identity changed. Close this form and reload the patient before preparing another request.';
				return;
			}
			const result = (
				await server.post<CarivaServerResp<IdentityCorrection>>(
					corrections.list(this.session, this.patient, { offset: 0, limit: 10 }).path,
					{ ...payload, request_key: this.intent.key }
				)
			).data.data;
			if (!this.allowed()) return;
			if (result.patient_uid !== this.patient) throw new Error();
			this.intent = null;
			return result;
		} catch (error) {
			if (this.allowed()) {
				this.conflict = isAxiosError(error) && error.response?.status === 409;
				this.error = this.conflict
					? 'This request conflicts with the current patient identity or an existing request. Close this form and reload the patient.'
					: 'Unable to confirm submission. Retry to safely check the same request.';
			}
		} finally {
			this.busy = false;
		}
	}
	dispose() {
		this.intent = null;
		this.session = '';
		this.error = '';
	}
}
