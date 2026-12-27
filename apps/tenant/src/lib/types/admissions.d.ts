type AdmissionStatus = 'admitted' | 'discharged';
type AdmissionSource = 'emergency' | 'outpatient' | 'direct' | 'referral' | 'transfer_in';
type DischargeOutcome =
	| 'home'
	| 'transferred_out'
	| 'referred'
	| 'against_medical_advice'
	| 'absconded'
	| 'deceased';
type AdmissionAction = 'discharge';

interface AdmissionScope {
	tenantUid: string;
	branchUid: string;
}

interface AdmissionBedSummary {
	assignment_uid: string;
	bed_uid: string;
	bed_label: string;
	ward_uid: string;
	ward_name: string;
	assigned_at: string;
}

interface AdmissionItem {
	uid: string;
	tenant_uid: string;
	branch_uid: string;
	patient_uid: string;
	encounter_uid: string;
	encounter_no: string;
	source_encounter_uid?: string | null;
	admission_no: string;
	status: string;
	source: string;
	reason_for_admission: string | null;
	admitted_at: string;
	attending_uid: string | null;
	discharged_at: string | null;
	discharged_by_uid: string | null;
	discharge_disposition: string | null;
	patient?: EncounterPatientSummary | null;
	attending?: EncounterPersonSummary | null;
	current_bed?: AdmissionBedSummary | null;
	allowed_actions: string[];
}

interface AdmissionQueryParams extends CarivaBaseQueryParams {
	patient_uid?: string;
	status?: AdmissionStatus;
	ward_uid?: string;
	has_bed?: boolean;
}

interface CreateAdmissionPayload {
	patient_uid: string;
	source: AdmissionSource;
	attending_uid: string | null;
	reason_for_admission: string | null;
	source_encounter_uid: string | null;
	bed_uid: string | null;
}

interface DischargeAdmissionPayload {
	discharge_disposition: DischargeOutcome;
}

interface AdmitContext extends AdmissionScope {
	patientUid: string;
	patientName: string;
	patientNo: string;
	timezone: string;
	session: string;
	encounterUid?: string;
}

interface DischargeContext extends AdmissionScope {
	timezone: string;
	session: string;
	item: AdmissionItem;
	fromStay?: boolean;
}

type AdmissionAttempt =
	| { operation: 'admit'; key: string; payload: CreateAdmissionPayload }
	| { operation: 'discharge'; item: AdmissionItem; payload: DischargeAdmissionPayload };
