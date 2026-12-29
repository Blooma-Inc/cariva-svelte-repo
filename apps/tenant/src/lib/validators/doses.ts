import { z } from 'zod';
import { AdmissionBedSchema } from './admissions';
import {
	doseValueSchema,
	prescribingRoutes,
	prescribingUnits,
	PrescriptionCatalogueItemSchema
} from './prescriptions';

const OrderedDoseSchema = z.object({
	dose_value: z.string(),
	dose_unit: z.string(),
	route: z.string(),
	dosage_text: z.string()
});

export const DoseRecordSchema = z.object({
	uid: z.uuid(),
	prescription_uid: z.uuid(),
	prescription_status: z.string().nullish(),
	prescription_revision: z.number().int().nullish(),
	encounter_uid: z.uuid(),
	admission_uid: z.uuid().nullable(),
	patient_tenant_link_uid: z.uuid(),
	scheduled_for: z.string().nullable(),
	outcome: z.string(),
	occurred_at: z.string(),
	recorded_at: z.string(),
	is_late_entry: z.boolean(),
	dose_value: z.string().nullable(),
	dose_unit: z.string().nullable(),
	route: z.string().nullable(),
	performer_uid: z.uuid(),
	performer_name: z.string(),
	reason_code: z.string().nullable(),
	note: z.string().nullable(),
	medication: PrescriptionCatalogueItemSchema,
	ordered_dose: OrderedDoseSchema,
	status: z.string(),
	status_reason: z.string().nullable(),
	status_changed_by_name: z.string().nullable(),
	status_changed_at: z.string().nullable(),
	revision: z.number().int(),
	allowed_actions: z.array(z.string()).default([])
});

export const DoseItemSchema = z.object({
	prescription_uid: z.uuid(),
	prescription_revision: z.number().int(),
	prescription_status: z.string(),
	encounter_uid: z.uuid(),
	admission_uid: z.uuid(),
	patient: z.object({
		uid: z.uuid(),
		display_name: z.string(),
		patient_no: z.string(),
		date_of_birth: z.string(),
		birth_date_precision: z.enum(['exact', 'estimated']),
		gender: z.string()
	}),
	current_bed: AdmissionBedSchema.nullable(),
	medication: PrescriptionCatalogueItemSchema,
	ordered_dose: OrderedDoseSchema,
	order_notes: z.string().nullable(),
	kind: z.string(),
	scheduled_for: z.string().nullable(),
	state: z.string().nullable(),
	record: DoseRecordSchema.nullable(),
	last_given_at: z.string().nullable(),
	next_allowed_at: z.string().nullable(),
	allergy_summary: z.object({
		assessment_state: z.string(),
		active_risks: z.array(z.object({ substance: z.string(), criticality: z.string() })).optional(),
		active_risk_count: z.number().int(),
		high_criticality_count: z.number().int(),
		unknown_criticality_count: z.number().int(),
		list_revision: z.number().int()
	}),
	allergies_changed_since_order: z.boolean(),
	allowed_actions: z.array(z.string())
});

export const RecordDoseResultSchema = z.object({
	item: DoseRecordSchema,
	replayed: z.boolean().optional()
});
export const CorrectDoseResultSchema = RecordDoseResultSchema.extend({
	replacement: DoseRecordSchema.nullish()
});

export const RecordDoseSchema = z.strictObject({
	expected_prescription_revision: z.number().int().min(1),
	scheduled_for: z.string().nullable(),
	outcome: z.enum(['given', 'withheld', 'refused', 'missed']),
	occurred_at: z.iso.datetime(),
	dose_value: doseValueSchema.nullable(),
	dose_unit: z.enum(prescribingUnits).nullable(),
	route: z.enum(prescribingRoutes).nullable(),
	reason_code: z.string().min(1).max(40).nullable(),
	note: z.string().trim().min(1).max(1000).nullable(),
	allergies_acknowledged: z.boolean(),
	allergy_list_revision: z.number().int().min(0).nullable()
});
export const CorrectDoseSchema = z.strictObject({
	expected_revision: z.number().int().min(1),
	reason: z.string().trim().min(1).max(1000),
	replacement: RecordDoseSchema.nullable()
});

export const DoseDraftSchema = z.object({
	outcome: z.string(),
	dose_value: z.string(),
	earlier: z.boolean(),
	occurred_at: z.string(),
	reason_code: z.string(),
	note: z.string().trim().max(1000, 'Use 1,000 characters or fewer.'),
	allergies_checked: z.boolean(),
	wrong: z.string().trim().max(1000, 'Use 1,000 characters or fewer.'),
	replace: z.boolean()
});
