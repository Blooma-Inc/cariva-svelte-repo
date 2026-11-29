type EncounterClass = 'outpatient' | 'emergency' | 'inpatient';

type EncounterStatus =
	| 'in_progress'
	| 'discharged'
	| 'completed'
	| 'cancelled'
	| 'discontinued'
	| 'entered_in_error';

type EncounterAction = 'assign_practitioner' | 'complete' | 'discontinue';
interface EncounterPersonSummary {
	uid: string;
	display_name: string;
}
interface EncounterPatientSummary extends EncounterPersonSummary {
	patient_no: string;
}
interface EncounterBranchContext {
	uid: string;
	name: string;
	timezone: string;
}
interface EncounterQueryParams extends CarivaBaseQueryParams {
	patient_uid?: string;
	appointment_uid?: string;
	primary_practitioner_uid?: string;
	encounter_class?: EncounterClass;
	status?: EncounterStatus;
	started_from?: string;
	started_to?: string;
}
interface EncounterItem extends BaseItem {
	patient: EncounterPatientSummary | null;
	primary_practitioner: EncounterPersonSummary | null;
	allowed_actions: EncounterAction[];
	appointment_uids: string[];
	tenant_uid: string;
	branch_uid: string;
	patient_uid: string;
	patient_tenant_link_uid: string;
	part_of_encounter_uid: string | null;
	encounter_no: string;
	encounter_class: EncounterClass;
	encounter_types: string[];
	status: EncounterStatus;
	started_at: string;
	ended_at: string | null;
	created_by_uid: string;
	primary_practitioner_uid: string | null;
	reason_for_visit: string | null;
}

interface EncounterTypeItem {
	value: string;
	label: string;
}

interface CreateEncounterPayload {
	patient_uid: string;
	encounter_class: 'outpatient' | 'emergency';
	encounter_types: string[];
	reason_for_visit: string | null;
}

interface EncounterDetailItem extends EncounterItem {
	created_by: EncounterPersonSummary | null;
}
interface EncounterHistoryItem extends BaseItem {
	tenant_uid: string;
	branch_uid: string;
	encounter_uid: string;
	status: EncounterStatus | 'unknown';
	changed_at: string;
	changed_by_uid: string;
	changed_by: EncounterPersonSummary | null;
}
interface EncounterPractitionerHistoryItem extends BaseItem {
	tenant_uid: string;
	branch_uid: string;
	encounter_uid: string;
	changed_at: string;
	changed_by: EncounterPersonSummary | null;
	previous_practitioner: EncounterPersonSummary | null;
	primary_practitioner: EncounterPersonSummary | null;
}
