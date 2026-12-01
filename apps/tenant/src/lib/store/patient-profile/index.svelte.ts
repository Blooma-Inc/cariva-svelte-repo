import { isAxiosError } from 'axios';
import server from '$lib/requests';
import type { RootStore } from '../index.svelte';
import { patients } from '$lib/hooks/patients/fetch-key-factory';
import { profileEditSession, matchesProfile } from '$lib/utils/patient-profile-edit';
import { parseError } from '$lib/utils/errorHandler';

export default class PatientProfileStore {
	busy = $state(false);
	error = $state('');
	conflict = $state(false);
	private intent: { fingerprint: string; key: string } | null = null;
	constructor(private root: RootStore) {}
	resetError() {
		this.error = '';
		this.conflict = false;
	}
	async save(
		patient: string,
		link: string,
		session: string,
		patch: Omit<PatientProfilePatch, 'request_key'>
	) {
		const allowed = () => !!session && session === profileEditSession(this.root);
		if (this.busy || this.conflict || !allowed()) return;
		const tenant = this.root.AppStore.currentTenant.uid ?? '';
		const fingerprint = JSON.stringify([session, patient, link, patch]);
		if (this.intent?.fingerprint !== fingerprint)
			this.intent = { fingerprint, key: crypto.randomUUID() };
		this.busy = true;
		this.error = '';
		try {
			const result = (
				await server.patch<CarivaServerResp<TenantPatientProfile>>(
					patients.profile(patient, tenant).path,
					{ ...patch, request_key: this.intent.key }
				)
			).data.data;
			if (!allowed()) return;
			if (!matchesProfile(result, patient, link))
				throw new Error(
					'The updated profile does not match this patient and tenant. Reload before continuing.'
				);
			this.intent = null;
			return result;
		} catch (error) {
			if (allowed()) {
				this.conflict = isAxiosError(error) && error.response?.status === 409;
				this.error = this.conflict
					? 'This profile changed or this edit could not be applied. Reload the profile and review it before saving again.'
					: parseError(error);
			}
		} finally {
			this.busy = false;
		}
	}
}
