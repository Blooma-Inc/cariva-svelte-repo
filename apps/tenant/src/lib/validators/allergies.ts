import { z } from 'zod';

export const AllergyReactionSchema = z
	.object({
		uid: z.union([z.uuid(), z.null()]).optional(),
		manifestations: z.array(z.string().min(1).max(200)).min(1).max(10),
		severity: z.union([z.enum(['mild', 'moderate', 'severe']), z.null()]).optional(),
		occurred_on: z.union([z.iso.date(), z.null()]).optional(),
		description: z.union([z.string().min(1).max(4000), z.null()]).optional()
	})
	.strict();

export const AllergyHistoryContentSchema = z
	.object({
		substance: z.string().min(1).max(200),
		category: z.enum(['medication', 'food', 'environment', 'biologic']),
		mechanism: z.union([z.enum(['allergy', 'intolerance']), z.null()]).optional(),
		clinical_status: z.enum(['active', 'inactive', 'resolved']),
		verification_status: z.enum([
			'unconfirmed',
			'presumed',
			'confirmed',
			'refuted',
			'entered-in-error'
		]),
		criticality: z.enum(['low', 'high', 'unable-to-assess']),
		onset_date: z.union([z.iso.date(), z.null()]).optional(),
		onset_text: z.union([z.string().min(1).max(200), z.null()]).optional(),
		last_occurrence: z.union([z.iso.date(), z.null()]).optional(),
		information_source: z.union([z.string().min(1).max(200), z.null()]).optional(),
		notes: z.union([z.string().min(1).max(4000), z.null()]).optional(),
		reactions: z.array(AllergyReactionSchema).max(20).optional()
	})
	.strict();

export const AllergyChangeSnapshotSchema = z
	.object({
		before: z.union([AllergyHistoryContentSchema, z.null()]),
		after: AllergyHistoryContentSchema,
		reason: z.union([z.string().min(1).max(1000), z.null()])
	})
	.strict();

export const AllergyReviewSnapshotSchema = z
	.object({
		finding: z.enum(['allergies_recorded', 'no_known_allergies', 'unable_to_ascertain']),
		information_source: z.union([z.string().min(1).max(200), z.null()]),
		notes: z.union([z.string().min(1).max(4000), z.null()])
	})
	.strict();

export const AllergyEventItemSchema = z.object({
	uid: z.uuid(),
	tenant_uid: z.uuid(),
	patient_uid: z.uuid(),
	patient_tenant_link_uid: z.uuid(),
	branch_uid: z.uuid(),
	encounter_uid: z.uuid(),
	allergy_uid: z.union([z.uuid(), z.null()]),
	actor_uid: z.uuid(),
	actor_name: z.string(),
	operation: z.enum(['create', 'update', 'entered_in_error', 'review']),
	finding: z.union([
		z.enum(['allergies_recorded', 'no_known_allergies', 'unable_to_ascertain']),
		z.null()
	]),
	reviewed_list_revision: z.union([z.number().int(), z.null()]),
	list_revision: z.number().int(),
	recorded_at: z.iso.datetime({ offset: true }),
	snapshot: z.union([AllergyChangeSnapshotSchema, AllergyReviewSnapshotSchema])
});

export const AllergyItemSchema = z
	.object({
		substance: z.string().min(1).max(200),
		category: z.enum(['medication', 'food', 'environment', 'biologic']),
		mechanism: z.union([z.enum(['allergy', 'intolerance']), z.null()]).optional(),
		clinical_status: z.enum(['active', 'inactive', 'resolved']),
		verification_status: z.enum([
			'unconfirmed',
			'presumed',
			'confirmed',
			'refuted',
			'entered-in-error'
		]),
		criticality: z.enum(['low', 'high', 'unable-to-assess']),
		onset_date: z.union([z.iso.date(), z.null()]).optional(),
		onset_text: z.union([z.string().min(1).max(200), z.null()]).optional(),
		last_occurrence: z.union([z.iso.date(), z.null()]).optional(),
		information_source: z.union([z.string().min(1).max(200), z.null()]).optional(),
		notes: z.union([z.string().min(1).max(4000), z.null()]).optional(),
		reactions: z.array(AllergyReactionSchema).max(20).optional(),
		uid: z.uuid(),
		tenant_uid: z.uuid(),
		patient_uid: z.uuid(),
		patient_tenant_link_uid: z.uuid(),
		source_branch_uid: z.uuid(),
		source_encounter_uid: z.uuid(),
		recorder_uid: z.uuid(),
		recorder_name: z.string(),
		recorded_at: z.iso.datetime({ offset: true }),
		revision: z.number().int(),
		updated_by_uid: z.uuid(),
		updated_by_name: z.string(),
		updated_at: z.iso.datetime({ offset: true }),
		entered_in_error_reason: z.union([z.string(), z.null()]).optional(),
		entered_in_error_by_uid: z.union([z.uuid(), z.null()]).optional(),
		entered_in_error_at: z.union([z.iso.datetime({ offset: true }), z.null()]).optional(),
		allowed_actions: z.array(z.enum(['update', 'entered_in_error'])).optional()
	})
	.strict();

export const AllergySummarySchema = z.object({
	assessment_state: z.enum([
		'not_assessed',
		'no_known_allergies',
		'unable_to_ascertain',
		'allergies_recorded'
	]),
	active_risk_count: z.number().int(),
	high_criticality_count: z.number().int(),
	unknown_criticality_count: z.number().int(),
	historical_count: z.number().int(),
	list_revision: z.number().int(),
	last_review: z.union([AllergyEventItemSchema, z.null()]),
	review_is_current: z.boolean()
});

export const AllergyPageSchema = z.object({
	items: z.array(AllergyItemSchema),
	summary: AllergySummarySchema
});

export const AllergyMutationResultSchema = z.object({
	item: z.union([AllergyItemSchema, z.null()]),
	review: z.union([AllergyEventItemSchema, z.null()]),
	list_revision: z.number().int(),
	summary: AllergySummarySchema,
	assessment_changed: z.boolean(),
	replayed: z.boolean().optional()
});

export const CreateAllergySchema = z
	.object({
		substance: z.string().min(1).max(200),
		category: z.enum(['medication', 'food', 'environment', 'biologic']),
		mechanism: z.union([z.enum(['allergy', 'intolerance']), z.null()]).optional(),
		clinical_status: z.enum(['active', 'inactive', 'resolved']),
		verification_status: z.enum(['unconfirmed', 'presumed', 'confirmed', 'refuted']),
		criticality: z.enum(['low', 'high', 'unable-to-assess']),
		onset_date: z.union([z.iso.date(), z.null()]).optional(),
		onset_text: z.union([z.string().min(1).max(200), z.null()]).optional(),
		last_occurrence: z.union([z.iso.date(), z.null()]).optional(),
		information_source: z.union([z.string().min(1).max(200), z.null()]).optional(),
		notes: z.union([z.string().min(1).max(4000), z.null()]).optional(),
		reactions: z.array(AllergyReactionSchema).max(20).optional(),
		expected_list_revision: z.number().int().min(0)
	})
	.strict();

export const UpdateAllergySchema = z
	.object({
		expected_list_revision: z.number().int().min(0),
		expected_revision: z.number().int().min(1),
		reason: z.union([z.string().min(1).max(1000), z.null()]).optional(),
		substance: z.string().min(1).max(200).optional(),
		category: z.enum(['medication', 'food', 'environment', 'biologic']).optional(),
		mechanism: z.union([z.enum(['allergy', 'intolerance']), z.null()]).optional(),
		clinical_status: z.enum(['active', 'inactive', 'resolved']).optional(),
		verification_status: z.enum(['unconfirmed', 'presumed', 'confirmed', 'refuted']).optional(),
		criticality: z.enum(['low', 'high', 'unable-to-assess']).optional(),
		onset_date: z.union([z.iso.date(), z.null()]).optional(),
		onset_text: z.union([z.string().min(1).max(200), z.null()]).optional(),
		last_occurrence: z.union([z.iso.date(), z.null()]).optional(),
		information_source: z.union([z.string().min(1).max(200), z.null()]).optional(),
		notes: z.union([z.string().min(1).max(4000), z.null()]).optional(),
		reactions: z.array(AllergyReactionSchema).max(20).optional()
	})
	.strict();

export const CorrectAllergySchema = z
	.object({
		expected_list_revision: z.number().int().min(0),
		expected_revision: z.number().int().min(1),
		reason: z.string().min(1).max(1000)
	})
	.strict();

export const ReviewAllergiesSchema = z
	.object({
		expected_list_revision: z.number().int().min(0),
		finding: z.enum(['allergies_recorded', 'no_known_allergies', 'unable_to_ascertain']),
		information_source: z.union([z.string().min(1).max(200), z.null()]).optional(),
		notes: z.union([z.string().min(1).max(4000), z.null()]).optional()
	})
	.strict();
