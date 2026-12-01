import { z } from 'zod';
import { isValidPhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js';
const text = (max = 100) => z.string().trim().max(max);
const email = z
	.string()
	.trim()
	.max(255)
	.refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email or leave it blank.');
const phone = text(20).refine(
	(v) => !v || isValidPhoneNumber(v, 'NG'),
	'Enter a valid phone number including its country code.'
);
export const PersonalContactSchema = z
	.object({
		nationality: text(),
		state_of_origin: text(),
		lga_of_origin: text(),
		religion: text(),
		occupation: text(150),
		education_level: text(200),
		email,
		primary_phone: phone,
		secondary_phone: phone,
		add_address: z.boolean(),
		address: z.string(),
		lga: z.string(),
		state: z.string(),
		country: z.string(),
		zip_code: z.string()
	})
	.superRefine((data, ctx) => {
		if (!data.add_address) return;
		const parsed = z
			.object({
				address: z.string().trim().min(1, 'Enter a street address, or turn off this section.'),
				lga: text(),
				state: text(),
				country: text(),
				zip_code: text()
			})
			.safeParse(data);
		if (!parsed.success)
			for (const issue of parsed.error.issues)
				ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
	});
const personFields = {
	full_name: z.string(),
	relationship_to_patient: z.string(),
	primary_phone: z.string(),
	secondary_phone: z.string(),
	email: z.string(),
	street_address: z.string()
};
export const PersonValueSchema = z.object({
	full_name: text(200).min(1, 'Enter the contact’s name.'),
	relationship_to_patient: text().min(1, 'Enter their relationship to the patient.'),
	primary_phone: phone.refine((v) => !!v, 'Enter the primary phone number.'),
	secondary_phone: phone,
	email,
	street_address: z.string().trim()
});
export const ContactPersonsSchema = z
	.object({
		add_first: z.boolean(),
		first: z.object(personFields),
		add_second: z.boolean(),
		second: z.object(personFields),
		add_kin: z.boolean(),
		kin: z.object(personFields)
	})
	.superRefine((data, ctx) => {
		for (const [enabled, name] of [
			[data.add_first, 'first'],
			[data.add_second, 'second'],
			[data.add_kin, 'kin']
		] as const) {
			if (!enabled) continue;
			const parsed = PersonValueSchema.safeParse(data[name]);
			if (!parsed.success)
				for (const issue of parsed.error.issues)
					ctx.addIssue({ code: 'custom', path: [name, ...issue.path], message: issue.message });
		}
		if (data.add_second && !data.add_first)
			ctx.addIssue({
				code: 'custom',
				path: ['add_second'],
				message: 'Add the first emergency contact before the second.'
			});
	});
export const InsuranceDetailsSchema = z
	.object({
		add_insurance: z.boolean(),
		insurance_type: z.string(),
		provider_name: z.string(),
		enrollee_id: z.string(),
		plan_name: z.string()
	})
	.superRefine((data, ctx) => {
		if (!data.add_insurance) return;
		const schema = z.object({
			insurance_type: text(200).min(1, 'Enter the insurance type.'),
			provider_name: text(200),
			enrollee_id: text(),
			plan_name: text(200)
		});
		const parsed = schema.safeParse(data);
		if (!parsed.success)
			for (const issue of parsed.error.issues)
				ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
	});
export type FullRegistrationDraft = {
	personal: z.infer<typeof PersonalContactSchema>;
	contacts: z.infer<typeof ContactPersonsSchema>;
	insurance: z.infer<typeof InsuranceDetailsSchema>;
};
export function blankFullRegistration(): FullRegistrationDraft {
	const person = () => ({
		full_name: '',
		relationship_to_patient: '',
		primary_phone: '',
		secondary_phone: '',
		email: '',
		street_address: ''
	});
	return {
		personal: {
			nationality: '',
			state_of_origin: '',
			lga_of_origin: '',
			religion: '',
			occupation: '',
			education_level: '',
			email: '',
			primary_phone: '',
			secondary_phone: '',
			add_address: false,
			address: '',
			lga: '',
			state: '',
			country: '',
			zip_code: ''
		},
		contacts: {
			add_first: false,
			first: person(),
			add_second: false,
			second: person(),
			add_kin: false,
			kin: person()
		},
		insurance: {
			add_insurance: false,
			insurance_type: '',
			provider_name: '',
			enrollee_id: '',
			plan_name: ''
		}
	};
}
const nullable = (value: string) => value.trim() || null;
const phoneValue = (value: string) =>
	value.trim() ? (parsePhoneNumberFromString(value, 'NG')?.number ?? value.trim()) : null;
export function registrationSupplements(draft: FullRegistrationDraft) {
	const p = PersonalContactSchema.parse(draft.personal),
		c = ContactPersonsSchema.parse(draft.contacts),
		i = InsuranceDetailsSchema.parse(draft.insurance);
	const details = {
		nationality: nullable(p.nationality),
		state_of_origin: nullable(p.state_of_origin),
		lga_of_origin: nullable(p.lga_of_origin),
		religion: nullable(p.religion),
		occupation: nullable(p.occupation),
		education_level: nullable(p.education_level)
	};
	const person = (
		value: typeof c.first,
		role: 'emergency_contact' | 'next_of_kin',
		priority: number
	) => {
		const parsed = PersonValueSchema.parse(value);
		return {
			...parsed,
			primary_phone: phoneValue(parsed.primary_phone)!,
			secondary_phone: phoneValue(parsed.secondary_phone),
			email: nullable(parsed.email),
			street_address: nullable(parsed.street_address),
			role,
			priority
		};
	};
	return {
		details: Object.values(details).some(Boolean) ? details : null,
		contact:
			p.email || p.primary_phone || p.secondary_phone
				? {
						email: nullable(p.email),
						primary_phone: phoneValue(p.primary_phone),
						secondary_phone: phoneValue(p.secondary_phone),
						is_primary: true
					}
				: null,
		address: p.add_address
			? {
					address: p.address.trim(),
					lga: nullable(p.lga),
					state: nullable(p.state),
					country: nullable(p.country),
					zip_code: nullable(p.zip_code),
					is_current: true
				}
			: null,
		first_emergency_contact: c.add_first ? person(c.first, 'emergency_contact', 1) : null,
		second_emergency_contact: c.add_second ? person(c.second, 'emergency_contact', 2) : null,
		next_of_kin: c.add_kin ? person(c.kin, 'next_of_kin', 1) : null,
		insurance: i.add_insurance
			? {
					insurance_type: i.insurance_type.trim(),
					provider_name: nullable(i.provider_name),
					enrollee_id: nullable(i.enrollee_id),
					plan_name: nullable(i.plan_name),
					is_primary: true
				}
			: null
	};
}
export type RegistrationSupplements = ReturnType<typeof registrationSupplements>;
