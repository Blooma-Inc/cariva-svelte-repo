import { isAxiosError } from 'axios';
import { z } from 'zod';
import {
	getPatientRegistrySearch,
	postCheckExisting,
	postLinkPatientToTenant,
	postPatientRegistration
} from '$lib/requests/patient';
import { parseError } from '$lib/utils/errorHandler';
import {
	canQuickRegister,
	patientSession,
	LinkConfirmationSchema,
	canDismissMatches,
	type RegistrationBio,
	type RegistrationPayload,
	type LinkConfirmation
} from '$lib/utils/patient-registration';
import { PERMISSIONS } from '$lib/configs/permissions';
import type { PatientRegistrySearch } from '$routes/(protected)/patients/register/components/registry-search.svelte';
import type { RootStore } from '../index.svelte';
const resultSchema = z.object({
	patient_uid: z.uuid(),
	patient_tenant_link_uid: z.uuid(),
	patient_no: z.string().min(1),
	outcome: z.enum(['created', 'linked', 'already_linked'])
});
class PatientStore {
	rootStore: RootStore;
	busy = $state(false);
	error = $state('');
	conflict = $state(false);
	private intent: { fingerprint: string; key: string } | null = null;
	private check: { session: string; bio: string; result: PatientExistenceCheckResult } | null =
		null;
	constructor(rootStore: RootStore) {
		this.rootStore = rootStore;
	}
	clearError() {
		this.error = '';
		this.conflict = false;
	}
	private key(operation: string, payload: unknown, session: string) {
		const fingerprint = JSON.stringify([session, operation, payload]);
		if (this.intent?.fingerprint !== fingerprint)
			this.intent = { fingerprint, key: crypto.randomUUID() };
		return this.intent.key;
	}
	private async run<T>(
		session: string,
		request: () => Promise<T>,
		quick = true
	): Promise<T | undefined> {
		if (this.busy) return;
		const allowed = () =>
			!!session &&
			session === patientSession(this.rootStore) &&
			(quick
				? canQuickRegister(this.rootStore)
				: this.rootStore.PermissionStore.can(PERMISSIONS.PATIENTS_REGISTRY_SEARCH));
		if (!allowed()) return;
		this.busy = true;
		this.clearError();
		try {
			const result = await request();
			if (allowed()) return result;
		} catch (error) {
			if (allowed()) {
				this.error = parseError(error);
				this.conflict = isAxiosError(error) && error.response?.status === 409;
				if (this.conflict) {
					this.check = null;
					this.intent = null;
				}
			}
		} finally {
			this.busy = false;
		}
	}
	async searchRegistry(params: PatientRegistrySearch) {
		return this.run(
			patientSession(this.rootStore),
			async () => (await getPatientRegistrySearch(params)).data.data,
			false
		);
	}
	async checkExistingPatients(bio: RegistrationBio, session: string) {
		this.check = null;
		const result = await this.run(session, async () => (await postCheckExisting(bio)).data.data);
		if (result) this.check = { session, bio: JSON.stringify(bio), result };
		return result;
	}
	async registerPatient(payload: RegistrationPayload, session: string) {
		return this.run(session, async () => {
			const check = this.check;
			if (!check || check.session !== session || check.bio !== JSON.stringify(payload.bio))
				throw new Error('Check for existing patients again before registering.');
			if (check.result.exists || check.result.candidates.length) {
				if (
					!canDismissMatches(check.result) ||
					!payload.dismissal_reason?.trim() ||
					payload.dismissal_reason.length > 1000 ||
					check.result.candidates.some((c) => !payload.dismissed_candidate_uids.includes(c.uid))
				)
					throw new Error(
						'Review every possible match and provide a reason before creating a distinct patient.'
					);
			}
			const response = await postPatientRegistration(
				payload,
				this.key('register', payload, session)
			);
			const result = resultSchema.parse(response.data.data);
			if (session === patientSession(this.rootStore)) this.intent = null;
			return result;
		});
	}
	async linkPatientToTenant(uid: string, payload: LinkConfirmation, session: string) {
		return this.run(session, async () => {
			LinkConfirmationSchema.parse(payload);
			if (
				!this.check ||
				this.check.session !== session ||
				this.check.bio !== JSON.stringify(payload.bio) ||
				!this.check.result.candidates.some((c) => c.uid === uid)
			)
				throw new Error('Check for existing patients again before linking.');
			const response = await postLinkPatientToTenant(
				uid,
				payload,
				this.key(`link:${uid}`, payload, session)
			);
			const result = resultSchema.parse(response.data.data);
			if (result.patient_uid !== uid)
				throw new Error(
					'The registration result does not match the selected patient. Retry to recover the result.'
				);
			if (session === patientSession(this.rootStore)) this.intent = null;
			return result;
		});
	}
}
export default PatientStore;
