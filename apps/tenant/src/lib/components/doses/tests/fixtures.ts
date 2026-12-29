import { PERMISSIONS } from '$lib/configs/permissions';
import { ids, uid } from '$lib/components/admissions/tests/fixtures';

export const grants = [
	PERMISSIONS.PATIENTS_READ,
	PERMISSIONS.ENCOUNTERS_READ,
	PERMISSIONS.PRESCRIPTIONS_READ,
	PERMISSIONS.ALLERGIES_READ,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_RECORD,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_CORRECT
];
export const scope = {
	tenantUid: ids.tenant,
	branchUid: ids.branch,
	patientUid: ids.patient,
	linkUid: uid(41),
	encounterUid: ids.stay,
	patientName: 'Musa Garba',
	timezone: 'Africa/Lagos',
	encounterNo: 'ENC/2026/000140',
	session: 'viewer',
	inpatient: true,
	mode: 'view'
} as PrescriptionContext;
export const medication = {
	uid: uid(50),
	system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
	version: '2026-12',
	code: '198440',
	display: 'Acetaminophen 500 MG Oral Tablet',
	term_type: 'SCD',
	source_uri: 'x',
	terms_uri: null,
	nafdac_number: null,
	source_reference: null,
	approved_by: null,
	approved_at: null,
	matched_alias: 'Paracetamol',
	brand: null,
	ingredients: [
		{
			code: '161',
			display: 'Acetaminophen',
			numerator_value: '500',
			numerator_unit: 'MG',
			denominator_value: '1',
			denominator_unit: 'tablet',
			active_ingredient: null
		}
	],
	dosage_form: { code: '1', display: 'Oral Tablet' },
	routes: ['oral'],
	dose_units: ['tablet'],
	catalogue_revision: 1,
	is_active: true,
	is_selectable: true
};
export const ordered = {
	dose_value: '2',
	dose_unit: 'tablet',
	route: 'oral',
	dosage_text: '2 tablets by mouth, 3 times a day at 06:00, 14:00 and 22:00.'
};
export const record = (over: Partial<DoseRecord> = {}) =>
	({
		uid: uid(60),
		prescription_uid: uid(70),
		prescription_status: 'prescribed',
		prescription_revision: 3,
		encounter_uid: ids.stay,
		admission_uid: uid(20),
		patient_tenant_link_uid: scope.linkUid,
		scheduled_for: '2026-12-28T05:00:00Z',
		outcome: 'given',
		occurred_at: '2026-12-28T05:05:00Z',
		recorded_at: '2026-12-28T05:05:00Z',
		is_late_entry: false,
		dose_value: '2',
		dose_unit: 'tablet',
		route: 'oral',
		performer_uid: ids.actor,
		performer_name: 'Funke Ade',
		reason_code: null,
		note: null,
		medication,
		ordered_dose: ordered,
		status: 'recorded',
		status_reason: null,
		status_changed_by_name: null,
		status_changed_at: null,
		revision: 1,
		allowed_actions: ['correct'],
		...over
	}) as DoseRecord;
export const order = (over: object = {}) => ({
	uid: uid(70),
	tenant_uid: ids.tenant,
	patient_uid: ids.patient,
	patient_tenant_link_uid: scope.linkUid,
	source_branch_uid: ids.branch,
	source_encounter_uid: ids.stay,
	group_uid: null,
	revision: 3,
	status: 'prescribed',
	medication,
	...ordered,
	frequency: 'Three times a day',
	schedule: null,
	schedule_timezone: null,
	ends_at: null,
	duration_value: null,
	duration_unit: null,
	patient_instructions: 'Take with water.',
	notes: null,
	prescriber_uid: ids.doctor,
	prescriber_name: 'Amina Bello',
	authored_at: '2026-12-27T08:20:00Z',
	allergy_list_revision: 1,
	allergy_acknowledged_by_uid: ids.doctor,
	allergy_acknowledged_at: '2026-12-27T08:20:00Z',
	status_reason: null,
	status_changed_by_uid: null,
	status_changed_by_name: null,
	status_changed_at: null,
	no_administrations_confirmed: null,
	allowed_actions: [],
	...over
});
export const allergyList = (revision = 1) => ({
	items: [
		{
			uid: uid(80),
			tenant_uid: ids.tenant,
			patient_uid: ids.patient,
			patient_tenant_link_uid: scope.linkUid,
			source_branch_uid: ids.branch,
			source_encounter_uid: ids.stay,
			recorder_uid: ids.doctor,
			recorder_name: 'Amina Bello',
			recorded_at: '2026-12-27T08:00:00Z',
			revision: 1,
			updated_by_uid: ids.doctor,
			updated_by_name: 'Amina Bello',
			updated_at: '2026-12-27T08:00:00Z',
			substance: 'Penicillin',
			category: 'medication',
			clinical_status: 'active',
			verification_status: 'confirmed',
			criticality: 'high',
			reactions: [{ manifestations: ['Rash'] }],
			allowed_actions: []
		}
	],
	summary: {
		assessment_state: 'allergies_recorded',
		active_risk_count: 1,
		high_criticality_count: 1,
		unknown_criticality_count: 0,
		historical_count: 0,
		list_revision: revision,
		last_review: null,
		review_is_current: false
	}
});
const reasons = (codes: Record<string, string>) =>
	Object.entries(codes).map(([code, display]) => ({ code, display }));
export const options = {
	administration_reasons: {
		given: reasons({ partial_dose: 'Smaller dose', given_early: 'Given early', other: 'Other' }),
		withheld: reasons({ nil_by_mouth: 'Nil by mouth', other: 'Other' }),
		refused: reasons({ patient_refused: 'Patient refused', other: 'Other' }),
		missed: reasons({ patient_absent: 'Patient was away', other: 'Other' })
	},
	schedule_shortcuts: [],
	routes: [],
	dose_units: [],
	duration_units: []
};
export const eligibility = {
	can_create: true,
	reason: null,
	cancellation_requires_no_administration_confirmation: true,
	credential_verification: 'not_available'
};
export const dose = (over: Partial<DoseItem> = {}) =>
	({
		prescription_uid: uid(70),
		prescription_revision: 3,
		prescription_status: 'prescribed',
		encounter_uid: ids.stay,
		admission_uid: uid(20),
		patient: {
			uid: ids.patient,
			display_name: 'Musa Garba',
			patient_no: 'CAR/SRH/0512',
			date_of_birth: '1988-03-04',
			birth_date_precision: 'exact',
			gender: 'male'
		},
		current_bed: {
			assignment_uid: uid(30),
			bed_uid: ids.bed,
			bed_label: 'Bed 4',
			ward_uid: ids.ward,
			ward_name: 'Male ward',
			assigned_at: '2026-12-26T10:30:00Z'
		},
		medication,
		ordered_dose: ordered,
		order_notes: null,
		kind: 'times',
		scheduled_for: '2026-12-28T13:00:00Z',
		state: 'due',
		record: null,
		last_given_at: null,
		next_allowed_at: null,
		allergy_summary: {
			assessment_state: 'allergies_recorded',
			active_risks: [{ substance: 'Penicillin', criticality: 'high' }],
			active_risk_count: 1,
			high_criticality_count: 1,
			unknown_criticality_count: 0,
			list_revision: 1
		},
		allergies_changed_since_order: false,
		allowed_actions: ['record'],
		...over
	}) as DoseItem;
