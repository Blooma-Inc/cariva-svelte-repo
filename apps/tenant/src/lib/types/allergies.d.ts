interface AllergyReaction {
	uid?: string | null;
	manifestations: Array<string>;
	severity?: 'mild' | 'moderate' | 'severe' | null;
	occurred_on?: string | null;
	description?: string | null;
}

interface AllergyHistoryContent {
	substance: string;
	category: 'medication' | 'food' | 'environment' | 'biologic';
	mechanism?: 'allergy' | 'intolerance' | null;
	clinical_status: 'active' | 'inactive' | 'resolved';
	verification_status: 'unconfirmed' | 'presumed' | 'confirmed' | 'refuted' | 'entered-in-error';
	criticality: 'low' | 'high' | 'unable-to-assess';
	onset_date?: string | null;
	onset_text?: string | null;
	last_occurrence?: string | null;
	information_source?: string | null;
	notes?: string | null;
	reactions?: Array<AllergyReaction>;
}

interface AllergyChangeSnapshot {
	before: AllergyHistoryContent | null;
	after: AllergyHistoryContent;
	reason: string | null;
}

interface AllergyReviewSnapshot {
	finding: 'allergies_recorded' | 'no_known_allergies' | 'unable_to_ascertain';
	information_source: string | null;
	notes: string | null;
}

interface AllergyEventItem {
	uid: string;
	tenant_uid: string;
	patient_uid: string;
	patient_tenant_link_uid: string;
	branch_uid: string;
	encounter_uid: string;
	allergy_uid: string | null;
	actor_uid: string;
	actor_name: string;
	operation: 'create' | 'update' | 'entered_in_error' | 'review';
	finding: 'allergies_recorded' | 'no_known_allergies' | 'unable_to_ascertain' | null;
	reviewed_list_revision: number | null;
	list_revision: number;
	recorded_at: string;
	snapshot: AllergyChangeSnapshot | AllergyReviewSnapshot;
}

interface AllergyItem {
	substance: string;
	category: 'medication' | 'food' | 'environment' | 'biologic';
	mechanism?: 'allergy' | 'intolerance' | null;
	clinical_status: 'active' | 'inactive' | 'resolved';
	verification_status: 'unconfirmed' | 'presumed' | 'confirmed' | 'refuted' | 'entered-in-error';
	criticality: 'low' | 'high' | 'unable-to-assess';
	onset_date?: string | null;
	onset_text?: string | null;
	last_occurrence?: string | null;
	information_source?: string | null;
	notes?: string | null;
	reactions?: Array<AllergyReaction>;
	uid: string;
	tenant_uid: string;
	patient_uid: string;
	patient_tenant_link_uid: string;
	source_branch_uid: string;
	source_encounter_uid: string;
	recorder_uid: string;
	recorder_name: string;
	recorded_at: string;
	revision: number;
	updated_by_uid: string;
	updated_by_name: string;
	updated_at: string;
	entered_in_error_reason?: string | null;
	entered_in_error_by_uid?: string | null;
	entered_in_error_at?: string | null;
	allowed_actions?: Array<'update' | 'entered_in_error'>;
}

interface AllergySummary {
	assessment_state:
		| 'not_assessed'
		| 'no_known_allergies'
		| 'unable_to_ascertain'
		| 'allergies_recorded';
	active_risk_count: number;
	high_criticality_count: number;
	unknown_criticality_count: number;
	historical_count: number;
	list_revision: number;
	last_review: AllergyEventItem | null;
	review_is_current: boolean;
}

interface AllergyPage {
	items: Array<AllergyItem>;
	summary: AllergySummary;
}

interface AllergyMutationResult {
	item: AllergyItem | null;
	review: AllergyEventItem | null;
	list_revision: number;
	summary: AllergySummary;
	assessment_changed: boolean;
	replayed?: boolean;
}

interface CreateAllergy {
	substance: string;
	category: 'medication' | 'food' | 'environment' | 'biologic';
	mechanism?: 'allergy' | 'intolerance' | null;
	clinical_status: 'active' | 'inactive' | 'resolved';
	verification_status: 'unconfirmed' | 'presumed' | 'confirmed' | 'refuted';
	criticality: 'low' | 'high' | 'unable-to-assess';
	onset_date?: string | null;
	onset_text?: string | null;
	last_occurrence?: string | null;
	information_source?: string | null;
	notes?: string | null;
	reactions?: Array<AllergyReaction>;
	expected_list_revision: number;
}

interface UpdateAllergy {
	expected_list_revision: number;
	expected_revision: number;
	reason?: string | null;
	substance?: string;
	category?: 'medication' | 'food' | 'environment' | 'biologic';
	mechanism?: 'allergy' | 'intolerance' | null;
	clinical_status?: 'active' | 'inactive' | 'resolved';
	verification_status?: 'unconfirmed' | 'presumed' | 'confirmed' | 'refuted';
	criticality?: 'low' | 'high' | 'unable-to-assess';
	onset_date?: string | null;
	onset_text?: string | null;
	last_occurrence?: string | null;
	information_source?: string | null;
	notes?: string | null;
	reactions?: Array<AllergyReaction>;
}

interface CorrectAllergy {
	expected_list_revision: number;
	expected_revision: number;
	reason: string;
}

interface ReviewAllergies {
	expected_list_revision: number;
	finding: 'allergies_recorded' | 'no_known_allergies' | 'unable_to_ascertain';
	information_source?: string | null;
	notes?: string | null;
}

type AllergyScope = PatientVitalsScope;
interface AllergyEncounterScope extends AllergyScope {
	branchUid: string;
	encounterUid: string;
}
type AllergyOperation = 'create' | 'update' | 'entered_in_error' | 'review';
interface AllergyContext extends AllergyEncounterScope {
	patientName: string;
	encounterNo: string;
	timezone: string;
	session: string;
	mode: AllergyOperation;
	item?: AllergyItem;
}
type AllergyAttempt =
	| { operation: 'create'; payload: CreateAllergy; key: string }
	| { operation: 'review'; payload: ReviewAllergies; key: string }
	| { operation: 'update'; payload: UpdateAllergy; item: AllergyItem }
	| { operation: 'entered_in_error'; payload: CorrectAllergy; item: AllergyItem };
