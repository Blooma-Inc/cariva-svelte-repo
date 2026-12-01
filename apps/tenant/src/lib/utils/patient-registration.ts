import { z } from 'zod';
import type { RegistrationSupplements } from './patient-supplements';
import { parseDate } from '@internationalized/date';
import { decodeJwt } from 'jose';
import { PERMISSIONS } from '$lib/configs/permissions';
import type { RootStore } from '$lib/store/index.svelte';
type PatientStores = Pick<RootStore, 'AuthStore' | 'AppStore' | 'PermissionStore'>;
export const QuickPatientSchema = z.object({
	first_name: z.string().trim().min(1, 'Enter the first name.').max(100),
	last_name: z.string().trim().min(1, 'Enter the last name.').max(100),
	other_name: z.string().trim().max(100),
	date_of_birth: z.string().refine((value) => {
		try {
			return (
				parseDate(value).toString() === value && value <= new Date().toISOString().slice(0, 10)
			);
		} catch {
			return false;
		}
	}, 'Enter a valid date of birth that is not in the future.'),
	gender: z.enum(['male', 'female'], { error: 'Select gender.' }),
	nin: z
		.string()
		.trim()
		.refine((value) => !value || /^\d{11}$/.test(value), 'Enter an 11-digit NIN or leave it blank.')
});
export type QuickPatient = z.infer<typeof QuickPatientSchema>;
export type RegistrationBio = Omit<QuickPatient, 'other_name' | 'nin'> & {
	other_name: string | null;
	nin: string | null;
};
export type RegistrationPayload = Partial<RegistrationSupplements> & {
	bio: RegistrationBio;
	dismissed_candidate_uids: string[];
	dismissal_reason: string | null;
	was_ambiguous_check: boolean;
};
export const confirmationMethods = [
	{ value: 'patient_or_guardian', label: 'Patient or guardian' },
	{ value: 'identity_document', label: 'Identity document' },
	{ value: 'facility_record', label: 'Facility record' }
] as const;
export const LinkConfirmationSchema = z.object({
	identity_confirmed: z.literal(true, {
		error: 'Confirm that you checked the patient’s identity.'
	}),
	confirmation_method: z.enum(['patient_or_guardian', 'identity_document', 'facility_record']),
	confirmation_note: z.string().trim().max(1000)
});
export type LinkConfirmation = z.infer<typeof LinkConfirmationSchema> & { bio: RegistrationBio };
export function registrationBio(input: QuickPatient): RegistrationBio {
	const value = QuickPatientSchema.parse(input);
	return { ...value, other_name: value.other_name || null, nin: value.nin || null };
}
export function patientSession(root: PatientStores) {
	try {
		const { user } = decodeJwt<{ user: { uid: string; tenant_uid: string; branch_uid?: string } }>(
			root.AuthStore.accessToken
		);
		return user.uid && user.tenant_uid === root.AppStore.currentTenant.uid
			? JSON.stringify([
					user.uid,
					user.tenant_uid,
					user.branch_uid,
					...[
						PERMISSIONS.PATIENTS_READ,
						PERMISSIONS.PATIENTS_REGISTRY_SEARCH,
						PERMISSIONS.PATIENT_REGISTER
					].map((p) => root.PermissionStore.can(p))
				])
			: '';
	} catch {
		return '';
	}
}
export function canQuickRegister(root: PatientStores) {
	return (
		!!patientSession(root) &&
		[
			PERMISSIONS.PATIENTS_READ,
			PERMISSIONS.PATIENTS_REGISTRY_SEARCH,
			PERMISSIONS.PATIENT_REGISTER
		].every((p) => root.PermissionStore.can(p))
	);
}
export function currentPatientLink(candidate: PatientSearchResultItem, tenant: string) {
	return candidate.patient_tenant_links?.find(
		(link) => link.tenant_uid === tenant && link.patient_uid === candidate.uid
	);
}
export function canDismissMatches(result: PatientExistenceCheckResult) {
	return result.confidence === 'possible' && result.candidates.length > 0;
}
