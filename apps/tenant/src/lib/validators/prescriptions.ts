import { z } from 'zod';
import { AllergySummarySchema } from './allergies';
export const PrescriptionCodingSchema = z.object({
	code: z.string().min(1).max(200),
	display: z.string().min(1).max(200)
});
export const PrescriptionIngredientSchema = z.object({
	code: z.string().min(1).max(200),
	display: z.string().min(1).max(200),
	numerator_value: z.string(),
	numerator_unit: z.string().min(1).max(200),
	denominator_value: z.string(),
	denominator_unit: z.string().min(1).max(200),
	active_ingredient: z.union([PrescriptionCodingSchema, z.null()]).optional()
});
export const PrescriptionCatalogueItemSchema = z.object({
	system: z.literal('http://www.nlm.nih.gov/research/umls/rxnorm').optional(),
	code: z.string(),
	version: z.string().min(1).max(200),
	display: z.string().min(1).max(1000),
	term_type: z.enum(['SCD', 'SBD']),
	ingredients: z.array(PrescriptionIngredientSchema).min(1).max(20),
	dosage_form: PrescriptionCodingSchema,
	brand: z.union([z.string().min(1).max(200), z.null()]).optional(),
	routes: z.array(z.literal('oral')).min(1).max(1),
	dose_units: z
		.array(z.enum(['tablet', 'capsule', 'mL']))
		.min(1)
		.max(3),
	source_uri: z.string(),
	terms_uri: z.literal('https://lhncbc.nlm.nih.gov/RxNav/TermsofService.html').optional(),
	uid: z.uuid(),
	catalogue_revision: z.number().int(),
	is_active: z.boolean(),
	is_selectable: z.boolean()
});
export const PrescriptionCataloguePageSchema = z.object({
	items: z.array(PrescriptionCatalogueItemSchema),
	ready: z.boolean(),
	attribution: z.string().optional()
});
export const PrescribingOptionSchema = z.object({
	code: z.string(),
	display: z.string(),
	system: z.string()
});
export const PrescribingOptionsSchema = z.object({
	routes: z.array(PrescribingOptionSchema),
	dose_units: z.array(PrescribingOptionSchema),
	duration_units: z.array(PrescribingOptionSchema)
});
export const PrescriptionEligibilitySchema = z.object({
	can_create: z.boolean(),
	reason: z.union([z.string(), z.null()]),
	cancellation_requires_no_administration_confirmation: z.boolean().optional(),
	credential_verification: z.literal('not_available').optional()
});
export const PrescribingContextSchema = z.object({
	patient_uid: z.uuid(),
	eligibility: PrescriptionEligibilitySchema,
	allergy_summary: AllergySummarySchema,
	allergy_read_token: z.union([z.string(), z.null()]),
	token_valid_for_seconds: z.number().int().optional()
});
export const PrescriptionItemSchema = z.object({
	uid: z.uuid(),
	tenant_uid: z.uuid(),
	patient_uid: z.uuid(),
	patient_tenant_link_uid: z.uuid(),
	source_branch_uid: z.uuid(),
	source_encounter_uid: z.uuid(),
	revision: z.number().int(),
	status: z.enum(['prescribed', 'cancelled', 'entered-in-error']),
	medication: PrescriptionCatalogueItemSchema,
	dose_value: z.string(),
	dose_unit: z.enum(['tablet', 'capsule', 'mL']),
	route: z.literal('oral'),
	frequency: z.string(),
	duration_value: z.number().int(),
	duration_unit: z.enum(['d', 'wk']),
	patient_instructions: z.string(),
	dosage_text: z.string(),
	notes: z.union([z.string(), z.null()]),
	prescriber_uid: z.uuid(),
	prescriber_name: z.string(),
	authored_at: z.string(),
	allergy_list_revision: z.number().int(),
	allergy_acknowledged_by_uid: z.uuid(),
	allergy_acknowledged_at: z.string(),
	status_reason: z.union([z.string(), z.null()]),
	status_changed_by_uid: z.union([z.uuid(), z.null()]),
	status_changed_by_name: z.union([z.string(), z.null()]),
	status_changed_at: z.union([z.string(), z.null()]),
	no_administrations_confirmed: z.union([z.boolean(), z.null()]),
	allowed_actions: z.array(z.enum(['cancel', 'entered_in_error']))
});
export const PrescriptionPageSchema = z.object({
	items: z.array(PrescriptionItemSchema),
	eligibility: PrescriptionEligibilitySchema
});
export const PrescriptionResultSchema = z.object({
	item: PrescriptionItemSchema,
	replayed: z.boolean().optional()
});
const nonblank = (max: number) => z.string().trim().min(1, 'Enter a value.').max(max);
export const PrescriptionReasonSchema = z.object({ reason: nonblank(1000) });
export const CancelPrescriptionSchema = PrescriptionReasonSchema.extend({
	expected_revision: z.number().int().min(1),
	no_administrations_occurred: z.literal(true, 'Confirm that no administrations have occurred.')
});
export const CorrectPrescriptionSchema = PrescriptionReasonSchema.extend({
	expected_revision: z.number().int().min(1)
});
export const PrescribeSchema = z.object({
	medication_uid: z.uuid('Choose a medication from the catalogue.'),
	medication_version: nonblank(200),
	expected_catalogue_revision: z.number().int().min(1),
	dose_value: z
		.string()
		.trim()
		.regex(/^\d+(\.\d{1,8})?$/, 'Enter a positive decimal dose, with at most 8 decimal places.')
		.refine(
			(v) => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 1_000_000_000,
			'Enter a dose greater than zero and no more than 1,000,000,000.'
		),
	dose_unit: z.enum(['tablet', 'capsule', 'mL']),
	route: z.literal('oral'),
	frequency: nonblank(200),
	duration_value: z.number().int().min(1).max(3650),
	duration_unit: z.enum(['d', 'wk']),
	patient_instructions: nonblank(1000),
	notes: z
		.string()
		.max(2000)
		.nullable()
		.optional()
		.transform((v) => v?.trim() || null),
	allergy_list_revision: z.number().int().min(0),
	allergy_read_token: nonblank(2048),
	allergy_acknowledged: z.literal(true, 'Acknowledge the allergy information before prescribing.')
});
