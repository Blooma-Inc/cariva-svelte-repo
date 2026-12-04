interface DiagnosisCodeItem {
	uid: string;
	code: string;
	display: string;
	system?: 'http://id.who.int/icd/release/11/mms';
	version: string;
	source_uri: string;
	is_active: boolean;
	is_selectable: boolean;
}

interface DiagnosisItem {
	uid: string;
	tenant_uid: string;
	branch_uid: string;
	encounter_uid: string;
	source_encounter_uid: string;
	patient_uid: string;
	patient_tenant_link_uid: string;
	code_uid: string;
	system: string;
	code_version: string;
	code: string;
	display: string;
	source_uri: string;
	clinical_status:
		| 'active'
		| 'recurrence'
		| 'relapse'
		| 'inactive'
		| 'remission'
		| 'resolved'
		| 'unknown';
	verification_status:
		| 'unconfirmed'
		| 'provisional'
		| 'differential'
		| 'confirmed'
		| 'refuted'
		| 'entered-in-error';
	supporting_notes: string | null;
	author_uid: string;
	created_at: string;
	updated_at: string;
	revision: number;
	encounter_diagnosis_uid: string;
	relationship_revision: number;
	relationship_updated_at?: string | null;
	priority: 'primary' | 'secondary';
	entered_in_error_at?: string | null;
	entered_in_error_by_uid?: string | null;
	entered_in_error_reason?: string | null;
	allowed_actions?: Array<'update' | 'entered_in_error'>;
}

interface DiagnosisRelationshipChange {
	diagnosis_uid: string;
	encounter_diagnosis_uid: string;
	priority: 'primary' | 'secondary';
	relationship_revision: number;
}

interface DiagnosisMutationResult {
	diagnosis: DiagnosisItem;
	affected_relationships: Array<DiagnosisRelationshipChange>;
}

interface CreateDiagnosis {
	code_uid: string;
	code_version: string;
	clinical_status:
		| 'active'
		| 'recurrence'
		| 'relapse'
		| 'inactive'
		| 'remission'
		| 'resolved'
		| 'unknown';
	verification_status: 'unconfirmed' | 'provisional' | 'differential' | 'confirmed' | 'refuted';
	priority?: 'primary' | 'secondary';
	supporting_notes?: string | null;
}

interface PrimaryDiagnosisRevision {
	expected_revision: number;
	expected_relationship_revision: number;
	diagnosis_uid: string;
}

interface EnterDiagnosisInError {
	expected_revision: number;
	expected_relationship_revision: number;
	reason: string;
}

type UpdateDiagnosis = {
	expected_revision: number;
	expected_relationship_revision: number;
} & Partial<CreateDiagnosis> & { replace_primary?: PrimaryDiagnosisRevision };
interface DiagnosisScope extends VitalsScope {
	linkUid: string;
}
interface DiagnosisContext extends DiagnosisScope {
	patientName: string;
	encounterNo: string;
	timezone: string;
	session: string;
	diagnosis?: DiagnosisItem;
	mode: 'create' | 'update' | 'entered_in_error';
}
type DiagnosisAttempt =
	| { operation: 'create'; payload: CreateDiagnosis; key: string }
	| { operation: 'update'; diagnosis: DiagnosisItem; payload: UpdateDiagnosis }
	| { operation: 'entered_in_error'; diagnosis: DiagnosisItem; payload: EnterDiagnosisInError };
