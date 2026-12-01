import { z } from 'zod';
import { parseDate } from '@internationalized/date';
export const identityFields = [
	{ key: 'first_name', label: 'First name' },
	{ key: 'last_name', label: 'Last name' },
	{ key: 'other_name', label: 'Other name (optional)' },
	{ key: 'date_of_birth', label: 'Date of birth' },
	{ key: 'gender', label: 'Gender' },
	{ key: 'nin', label: 'NIN (leave blank to clear)' }
] as const;
export type IdentityField = (typeof identityFields)[number]['key'];
export const IdentityProposalSchema = z
	.object({
		selected: z
			.array(z.enum(['first_name', 'last_name', 'other_name', 'date_of_birth', 'gender', 'nin']))
			.min(1, 'Select at least one field to correct.'),
		first_name: z.string().trim().max(100),
		last_name: z.string().trim().max(100),
		other_name: z.string().trim().max(100),
		date_of_birth: z.string(),
		gender: z.string(),
		nin: z.string().trim(),
		reason: z
			.string()
			.trim()
			.min(10, 'Explain the correction in at least 10 characters.')
			.max(2000),
		verification_method: z.enum(['patient_or_guardian', 'identity_document', 'facility_record']),
		verification_reference: z.string().trim().max(500)
	})
	.superRefine((value, ctx) => {
		for (const field of value.selected) {
			if ((field === 'first_name' || field === 'last_name') && !value[field])
				ctx.addIssue({ code: 'custom', path: [field], message: 'Enter a name.' });
			if (field === 'nin' && value.nin && !/^\d{11}$/.test(value.nin))
				ctx.addIssue({
					code: 'custom',
					path: [field],
					message: 'Enter an 11-digit NIN or leave blank to clear.'
				});
			if (field === 'gender' && !['male', 'female'].includes(value.gender))
				ctx.addIssue({ code: 'custom', path: [field], message: 'Select a gender.' });
			if (field === 'date_of_birth') {
				try {
					if (
						parseDate(value.date_of_birth).toString() !== value.date_of_birth ||
						value.date_of_birth > new Date().toISOString().slice(0, 10)
					)
						throw new Error();
				} catch {
					ctx.addIssue({ code: 'custom', path: [field], message: 'Enter a valid date of birth.' });
				}
			}
		}
	});
export type IdentityProposal = z.infer<typeof IdentityProposalSchema>;
export function proposedIdentity(input: IdentityProposal) {
	const value = IdentityProposalSchema.parse(input);
	return Object.fromEntries(value.selected.map((key) => [key, value[key] || null]));
}
