import { z } from 'zod';
import { clinicalStatuses, verificationStatuses } from '$lib/utils/diagnoses';
export const DiagnosisSchema = z.object({
	code_uid: z.uuid('Choose a diagnosis from the catalog.'),
	code_version: z.string().trim().min(1, 'Choose a versioned diagnosis.').max(20),
	clinical_status: z.enum(clinicalStatuses, 'Select the clinical status.'),
	verification_status: z.enum(verificationStatuses, 'Select the diagnostic certainty.'),
	priority: z.enum(['primary', 'secondary']),
	supporting_notes: z.string().trim().max(4000, 'Use at most 4,000 characters.').nullable()
});
export const DiagnosisReasonSchema = z.object({
	reason: z.string().trim().min(1, 'Enter a reason.').max(1000, 'Use at most 1,000 characters.')
});
const revisions = {
	expected_revision: z.number().int().min(1),
	expected_relationship_revision: z.number().int().min(1)
};
export const DiagnosisCorrectionSchema = DiagnosisReasonSchema.extend(revisions);
export const DiagnosisUpdateSchema = DiagnosisSchema.partial()
	.extend({
		...revisions,
		replace_primary: z.object({ diagnosis_uid: z.uuid(), ...revisions }).optional()
	})
	.refine(
		(value) => (value.code_uid === undefined) === (value.code_version === undefined),
		'Choose a diagnosis code and version together.'
	);
