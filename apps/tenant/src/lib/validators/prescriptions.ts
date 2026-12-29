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
	active_ingredient: z.union([PrescriptionCodingSchema, z.null()]).optional(),
	system: z.string().optional()
});
export const PrescriptionCatalogueItemSchema = z.object({
	system: z.string().optional(),
	code: z.string(),
	version: z.string().min(1).max(200),
	display: z.string().min(1).max(1000),
	term_type: z.string().nullish(),
	ingredients: z.array(PrescriptionIngredientSchema),
	dosage_form: PrescriptionCodingSchema,
	brand: z.union([z.string().min(1).max(200), z.null()]).optional(),
	routes: z.array(z.string()),
	dose_units: z.array(z.string()),
	source_uri: z.string().nullish(),
	terms_uri: z.string().nullish(),
	matched_alias: z.string().nullish(),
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
export const ScheduleShortcutSchema = z.object({
	code: z.string().min(1),
	display: z.string(),
	times: z.array(z.string()),
	every_days: z.number().int().min(1)
});
export const PrescribingOptionsSchema = z.object({
	administration_reasons: z
		.record(z.string(), z.array(z.object({ code: z.string(), display: z.string() })))
		.optional(),
	schedule_shortcuts: z.array(ScheduleShortcutSchema),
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
	status: z.string(),
	medication: PrescriptionCatalogueItemSchema,
	dose_value: z.string(),
	dose_unit: z.string(),
	route: z.string(),
	frequency: z.string(),
	schedule: z.looseObject({ kind: z.string() }).nullish(),
	schedule_timezone: z.string().nullish(),
	ends_at: z.string().nullish(),
	group_uid: z.uuid().nullish(),
	duration_value: z.number().int().nullable(),
	duration_unit: z.string().nullable(),
	patient_instructions: z.string(),
	dosage_text: z.string(),
	notes: z.union([z.string(), z.null()]),
	give_on_site: z.boolean().optional(),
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
	allowed_actions: z.array(z.string())
});
export const PrescriptionPageSchema = z.object({
	items: z.array(PrescriptionItemSchema),
	eligibility: PrescriptionEligibilitySchema
});
export const PrescriptionResultSchema = z.object({
	item: PrescriptionItemSchema,
	replayed: z.boolean().optional()
});
export const PrescriptionBatchResultSchema = z.object({
	group_uid: z.uuid(),
	items: z.array(PrescriptionItemSchema),
	replayed: z.boolean().optional()
});
const nonblank = (max: number) => z.string().trim().min(1, 'Enter a value.').max(max);
export const PrescriptionReasonSchema = z.object({ reason: nonblank(1000) });
export const CancelPrescriptionSchema = PrescriptionReasonSchema.extend({
	expected_revision: z.number().int().min(1),
	no_administrations_occurred: z.literal(true, 'Confirm that no administrations have occurred.')
});
export const StopPrescriptionSchema = PrescriptionReasonSchema.extend({
	expected_revision: z.number().int().min(1)
});
export const CorrectPrescriptionSchema = PrescriptionReasonSchema.extend({
	expected_revision: z.number().int().min(1)
});
export const prescribingUnits = [
	'tablet',
	'capsule',
	'mL',
	'mg',
	'g',
	'microgram',
	'international_unit',
	'ampoule',
	'vial',
	'puff',
	'drop',
	'application'
] as const;
export const prescribingRoutes = [
	'oral',
	'intravenous',
	'intramuscular',
	'subcutaneous',
	'inhaled',
	'topical',
	'rectal',
	'eye',
	'ear'
] as const;
export const DoseTimeSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Enter a time.');
const starts_at = z.iso.datetime({ offset: true });
export const PrescriptionScheduleSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('times'),
		starts_at,
		times: z.array(DoseTimeSchema).min(1).max(24),
		every_days: z.number().int().min(1).max(90)
	}),
	z.object({
		kind: z.literal('interval'),
		starts_at,
		interval_hours: z.number().int().min(1).max(72)
	}),
	z.object({ kind: z.literal('once'), starts_at }),
	z.object({
		kind: z.literal('as_needed'),
		starts_at,
		reason: nonblank(200),
		min_interval_hours: z.number().int().min(1).max(72),
		max_doses_24h: z.number().int().min(1).max(24)
	})
]);
export const doseValueSchema = z
	.string()
	.trim()
	.regex(/^\d+(\.\d{1,8})?$/, 'Enter a positive decimal dose, with at most 8 decimal places.')
	.refine(
		(v) => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 1_000_000_000,
		'Enter a dose greater than zero and no more than 1,000,000,000.'
	);
const lineFields = z.object({
	medication_uid: z.uuid('Choose a medication from the catalogue.'),
	medication_version: nonblank(200),
	expected_catalogue_revision: z.number().int().min(1),
	matched_alias: nonblank(200).optional(),
	give_on_site: z.literal(true).optional(),
	dose_value: doseValueSchema,
	dose_unit: z.enum(prescribingUnits),
	route: z.enum(prescribingRoutes),
	schedule: PrescriptionScheduleSchema,
	duration_value: z.number().int().min(1).max(3650).nullable(),
	duration_unit: z.enum(['d', 'wk']).nullable(),
	patient_instructions: nonblank(1000),
	notes: z
		.string()
		.max(2000)
		.nullable()
		.optional()
		.transform((v) => v?.trim() || null)
});
const hasValidCourse = (line: {
	schedule: { kind: string };
	duration_value: number | null;
	duration_unit: string | null;
}) =>
	(line.duration_value === null) === (line.duration_unit === null) &&
	(line.schedule.kind !== 'once' || line.duration_value === null);
export const PrescriptionLineSchema = lineFields.refine(
	hasValidCourse,
	'Check how long this medication should be given for.'
);
export const AllergyCheckSchema = z.object({
	allergy_acknowledged: z
		.boolean()
		.refine((v) => v, 'Acknowledge the allergy information before prescribing.')
});
export const maxPrescriptionLines = 20;
export const PrescribeBatchSchema = z.object({
	allergy_list_revision: z.number().int().min(0),
	allergy_read_token: nonblank(2048),
	allergy_acknowledged: z.literal(true, 'Acknowledge the allergy information before prescribing.'),
	items: z.array(PrescriptionLineSchema).min(1).max(maxPrescriptionLines)
});
export const PrescriptionDraftSchema = z.object({
	medication_uid: z.uuid('Choose a medication from the catalogue.'),
	matched_alias: z.string(),
	give_on_site: z.boolean(),
	dose_value: doseValueSchema,
	dose_unit: z.string().min(1, 'Select the dose unit.'),
	route: z.string().min(1, 'Select the route.'),
	how_often: z.string().min(1, 'Choose how often it is given.'),
	times: z.array(z.string()),
	every_days: z.string(),
	interval_hours: z.string(),
	reason: z.string().max(200),
	min_interval_hours: z.string(),
	max_doses_24h: z.string(),
	start: z.string(),
	starts_at: z.string(),
	until_stopped: z.boolean(),
	duration_value: z.string(),
	duration_unit: z.string(),
	patient_instructions: nonblank(1000),
	notes: z.string().max(2000)
});
