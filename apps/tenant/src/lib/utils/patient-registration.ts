import { z } from 'zod';
import type { RegistrationSupplements } from './patient-supplements';
import { parseDate } from '@internationalized/date';
import { decodeJwt } from 'jose';
import { PERMISSIONS } from '$lib/configs/permissions';
import { estimatedAge, patientDate } from './patient-profile';
import type { RootStore } from '$lib/store/index.svelte';
type PatientStores = Pick<RootStore, 'AuthStore' | 'AppStore' | 'PermissionStore'>;
function isBirthDate(value: string) {
	try {
		return parseDate(value).toString() === value && value <= new Date().toISOString().slice(0, 10);
	} catch {
		return false;
	}
}
const ageLimits = { years: 120, months: 23 } as const;
export const QuickPatientSchema = z
	.object({
		first_name: z.string().trim().min(1, 'Enter the first name.').max(100),
		last_name: z.string().trim().min(1, 'Enter the last name.').max(100),
		other_name: z.string().trim().max(100),
		birth_mode: z.enum(['known_date', 'estimated_age']).default('known_date'),
		date_of_birth: z.string(),
		age_value: z.string().trim().default(''),
		age_unit: z.enum(['years', 'months']).default('years'),
		gender: z.enum(['male', 'female'], { error: 'Select gender.' }),
		nin: z
			.string()
			.trim()
			.refine(
				(value) => !value || /^\d{11}$/.test(value),
				'Enter an 11-digit NIN or leave it blank.'
			)
	})
	.refine((value) => value.birth_mode === 'estimated_age' || isBirthDate(value.date_of_birth), {
		path: ['date_of_birth'],
		error: 'Enter a valid date of birth that is not in the future.',
		when: () => true
	})
	.refine(
		(value) =>
			value.birth_mode !== 'estimated_age' ||
			(/^\d{1,3}$/.test(value.age_value) && Number(value.age_value) <= ageLimits[value.age_unit]),
		{
			path: ['age_value'],
			error: 'Enter a whole number, up to 120 years or 23 months.',
			when: () => true
		}
	);
export type QuickPatient = z.infer<typeof QuickPatientSchema>;
export type RegistrationBio = Pick<QuickPatient, 'first_name' | 'last_name' | 'gender'> & {
	other_name: string | null;
	nin: string | null;
} & (
		| { date_of_birth: string; estimated_age?: undefined }
		| { estimated_age: EstimatedAge; date_of_birth?: undefined }
	);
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
export function registrationBio(input: z.input<typeof QuickPatientSchema>): RegistrationBio {
	const value = QuickPatientSchema.parse(input);
	return {
		first_name: value.first_name,
		last_name: value.last_name,
		other_name: value.other_name || null,
		...(value.birth_mode === 'estimated_age'
			? { estimated_age: { value: Number(value.age_value), unit: value.age_unit } }
			: { date_of_birth: value.date_of_birth }),
		gender: value.gender,
		nin: value.nin || null
	};
}
export function registrationBirthDate(bio: RegistrationBio) {
	return bio.estimated_age ? estimatedAge(bio.estimated_age) : patientDate(bio.date_of_birth);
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
