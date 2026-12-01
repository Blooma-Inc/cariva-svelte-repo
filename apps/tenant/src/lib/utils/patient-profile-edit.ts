import { z } from 'zod';
import { isValidPhoneNumber, parsePhoneNumber } from 'libphonenumber-js';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { patientSession } from './patient-registration';

export const profileSections = {
	personal_detail: 'Personal details',
	contacts: 'Contact details',
	addresses: 'Addresses',
	contact_persons: 'Emergency contacts and next of kin',
	insurances: 'Insurance'
} as const;
export type ProfileEditorSection = keyof typeof profileSections;
const text = z.string().trim();
export const ProfileRecordSchema = z
	.object({
		section: z.enum(['personal_detail', 'contacts', 'addresses', 'contact_persons', 'insurances']),
		nationality: text.max(100),
		state_of_origin: text.max(100),
		lga_of_origin: text.max(100),
		religion: text.max(100),
		occupation: text.max(150),
		education_level: text.max(200),
		email: text.max(255),
		primary_phone: text.max(20),
		secondary_phone: text.max(20),
		address: text,
		lga: text.max(100),
		state: text.max(100),
		country: text.max(100),
		zip_code: text.max(100),
		role: z.enum(['emergency_contact', 'next_of_kin']),
		priority: z.enum(['1', '2']),
		full_name: text.max(200),
		relationship_to_patient: text.max(100),
		street_address: text,
		insurance_type: text.max(200),
		provider_name: text.max(200),
		enrollee_id: text.max(100),
		plan_name: text.max(200),
		is_primary: z.boolean(),
		is_current: z.boolean()
	})
	.superRefine((value, ctx) => {
		const required =
			value.section === 'addresses'
				? ['address']
				: value.section === 'contact_persons'
					? ['full_name', 'relationship_to_patient', 'primary_phone']
					: value.section === 'insurances'
						? ['insurance_type']
						: [];
		for (const field of required)
			if (!value[field as keyof typeof value])
				ctx.addIssue({ code: 'custom', path: [field], message: 'This field is required.' });
		if (
			value.section === 'contacts' &&
			!value.email &&
			!value.primary_phone &&
			!value.secondary_phone
		)
			ctx.addIssue({
				code: 'custom',
				path: ['primary_phone'],
				message: 'Add a phone number or email address.'
			});
		if (value.section === 'contacts' || value.section === 'contact_persons') {
			for (const field of ['primary_phone', 'secondary_phone'] as const)
				if (value[field] && !isValidPhoneNumber(value[field], 'NG'))
					ctx.addIssue({ code: 'custom', path: [field], message: 'Enter a valid phone number.' });
			if (value.email && !z.email().safeParse(value.email).success)
				ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email address.' });
		}
	});
export type ProfileRecordForm = z.infer<typeof ProfileRecordSchema>;
export type ProfileTextField = Exclude<
	keyof ProfileRecordForm,
	'section' | 'role' | 'priority' | 'is_primary' | 'is_current'
>;
export const profileFields: Record<
	ProfileEditorSection,
	{ key: ProfileTextField; label: string }[]
> = {
	personal_detail: [
		{ key: 'nationality', label: 'Nationality (optional)' },
		{ key: 'state_of_origin', label: 'State of origin (optional)' },
		{ key: 'lga_of_origin', label: 'LGA of origin (optional)' },
		{ key: 'religion', label: 'Religion (optional)' },
		{ key: 'occupation', label: 'Occupation (optional)' },
		{ key: 'education_level', label: 'Education (optional)' }
	],
	contacts: [
		{ key: 'primary_phone', label: 'Primary phone (optional)' },
		{ key: 'secondary_phone', label: 'Secondary phone (optional)' },
		{ key: 'email', label: 'Email (optional)' }
	],
	addresses: [
		{ key: 'address', label: 'Street address' },
		{ key: 'country', label: 'Country (optional)' },
		{ key: 'state', label: 'State (optional)' },
		{ key: 'lga', label: 'LGA (optional)' },
		{ key: 'zip_code', label: 'Postal code (optional)' }
	],
	contact_persons: [
		{ key: 'full_name', label: 'Full name' },
		{ key: 'relationship_to_patient', label: 'Relationship to patient' },
		{ key: 'primary_phone', label: 'Primary phone' },
		{ key: 'secondary_phone', label: 'Secondary phone (optional)' },
		{ key: 'email', label: 'Email (optional)' },
		{ key: 'street_address', label: 'Street address (optional)' }
	],
	insurances: [
		{ key: 'insurance_type', label: 'Insurance type' },
		{ key: 'provider_name', label: 'Provider (optional)' },
		{ key: 'enrollee_id', label: 'Enrollee ID (optional)' },
		{ key: 'plan_name', label: 'Plan (optional)' }
	]
};
export function profileForm(
	section: ProfileEditorSection,
	record?: object | null
): ProfileRecordForm {
	const source = (record ?? {}) as Record<string, unknown>;
	const strings = Object.fromEntries(
		Object.values(profileFields)
			.flat()
			.map(({ key }) => [key, typeof source[key] === 'string' ? source[key] : ''])
	);
	return {
		...strings,
		section,
		role: source.role === 'next_of_kin' ? 'next_of_kin' : 'emergency_contact',
		priority: source.priority === 2 ? '2' : '1',
		is_primary: source.is_primary === true,
		is_current: source.is_current === true
	} as ProfileRecordForm;
}
export function profileValues(
	input: ProfileRecordForm
): Record<string, string | number | boolean | null> {
	const data = ProfileRecordSchema.parse(input);
	const values: Record<string, string | number | boolean | null> = Object.fromEntries(
		profileFields[data.section].map(({ key }) => [key, data[key] || null])
	);
	if (data.section === 'contacts' || data.section === 'contact_persons')
		for (const key of ['primary_phone', 'secondary_phone'] as const)
			if (data[key]) values[key] = parsePhoneNumber(data[key], 'NG').number;
	if (data.section === 'contacts' || data.section === 'insurances')
		values.is_primary = data.is_primary;
	if (data.section === 'addresses') values.is_current = data.is_current;
	if (data.section === 'contact_persons') {
		values.role = data.role;
		values.priority = Number(data.priority);
	}
	return values;
}
export function profileEditSession(root: RootStore) {
	return root.PermissionStore.canAll([
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.PATIENTS_PROFILE_UPDATE
	])
		? patientSession(root)
		: '';
}
export function matchesProfile(profile: TenantPatientProfile, patient: string, link: string) {
	return (
		profile.patient_uid === patient &&
		profile.patient_tenant_link_uid === link &&
		Number.isInteger(profile.revision) &&
		profile.revision >= 0
	);
}
