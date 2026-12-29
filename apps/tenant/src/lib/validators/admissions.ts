import { z } from 'zod';

const PersonSchema = z.object({ uid: z.string(), display_name: z.string() });

export const AdmissionBedSchema = z.object({
	assignment_uid: z.uuid(),
	bed_uid: z.uuid(),
	bed_label: z.string(),
	ward_uid: z.uuid(),
	ward_name: z.string(),
	assigned_at: z.string()
});

export const AdmissionItemSchema = z.object({
	uid: z.uuid(),
	tenant_uid: z.string(),
	branch_uid: z.string(),
	patient_uid: z.string(),
	encounter_uid: z.string(),
	encounter_no: z.string(),
	source_encounter_uid: z.string().nullish(),
	admission_no: z.string(),
	status: z.string(),
	source: z.string(),
	reason_for_admission: z.string().nullable(),
	admitted_at: z.string(),
	attending_uid: z.string().nullable(),
	discharged_at: z.string().nullable(),
	discharged_by_uid: z.string().nullable(),
	discharge_disposition: z.string().nullable(),
	patient: PersonSchema.extend({ patient_no: z.string() }).nullish(),
	attending: PersonSchema.nullish(),
	current_bed: AdmissionBedSchema.nullish(),
	allowed_actions: z.array(z.string()).default([])
});

export const AdmissionSourceSchema = z.enum([
	'emergency',
	'outpatient',
	'direct',
	'referral',
	'transfer_in'
]);

export const DischargeOutcomeSchema = z.enum([
	'home',
	'transferred_out',
	'referred',
	'against_medical_advice',
	'absconded',
	'deceased'
]);

export const CreateAdmissionSchema = z.strictObject({
	patient_uid: z.uuid(),
	source: AdmissionSourceSchema,
	attending_uid: z.uuid().nullable(),
	reason_for_admission: z.string().trim().min(1).nullable(),
	source_encounter_uid: z.uuid().nullable(),
	bed_uid: z.uuid().nullable()
});

export const DischargeAdmissionSchema = z.strictObject({
	discharge_disposition: DischargeOutcomeSchema
});

export const ChangeAttendingSchema = z.strictObject({
	attending_uid: z.uuid(),
	expected_attending_uid: z.uuid().nullable()
});

export const AssignBedSchema = z.strictObject({
	bed_uid: z.uuid(),
	expected_assignment_uid: z.uuid().nullable(),
	policy_override_reason: z.string().trim().min(1).max(1000).optional()
});

export const ReleaseBedSchema = z.strictObject({
	expected_assignment_uid: z.uuid(),
	reason: z.string().trim().min(1).max(1000)
});

const overrideFields = {
	conflict: z.boolean(),
	reason: z.string().trim().max(1000, 'Use 1,000 characters or fewer.')
};
const overrideReason = {
	path: ['reason'],
	message: 'Enter a reason for using this ward.'
};

export const AssignPatientFormSchema = z
	.object({ search: z.string(), admission: z.uuid('Choose a patient.'), ...overrideFields })
	.refine((value) => !value.conflict || !!value.reason, overrideReason);

export const PlacePatientFormSchema = z
	.object({
		ward: z.uuid('Choose a ward.'),
		bed: z.uuid('Choose a bed.'),
		...overrideFields
	})
	.refine((value) => !value.conflict || !!value.reason, overrideReason);

export const ReleaseFormSchema = z.object({
	reason: z
		.string()
		.trim()
		.min(1, 'Enter the reason for release.')
		.max(1000, 'Use 1,000 characters or fewer.')
});

export const AdmitFormSchema = z.object({
	source: AdmissionSourceSchema.or(z.literal('')).refine(Boolean, {
		message: 'Choose where the patient came from.'
	}),
	attending: z.string(),
	reason: z.string().trim().min(1, 'Enter the reason for admission.'),
	bed: z.string()
});

export function attendingFormSchema(current: string | null) {
	return z.object({
		attending: z
			.uuid('Choose a doctor.')
			.refine((value) => value !== current, 'This is already the attending doctor.')
	});
}

export const DischargeFormSchema = z
	.object({
		outcome: DischargeOutcomeSchema.or(z.literal('')).refine(Boolean, {
			message: 'Choose an outcome.'
		}),
		confirmed: z.boolean()
	})
	.refine((value) => value.confirmed || !needsOutcomeCheck(value.outcome), {
		path: ['confirmed'],
		message: 'Confirm this outcome.'
	});

export function needsOutcomeCheck(outcome: string) {
	return ['against_medical_advice', 'absconded', 'deceased'].includes(outcome);
}
