interface ClinicalNoteScope extends VitalsScope {
	linkUid: string;
}

interface ClinicalNoteContext extends ClinicalNoteScope {
	patientName: string;
	encounterNo: string;
	timezone: string;
	session: string;
	noteUid?: string;
}

type ClinicalNoteAction = 'update' | 'discard' | 'finalize';
type ClinicalNoteOperation = ClinicalNoteAction | 'create';

interface ClinicalNoteSummary extends BaseItem {
	tenant_uid: string;
	branch_uid: string;
	encounter_uid: string;
	patient_uid: string;
	patient_tenant_link_uid: string;
	author_uid: string;
	recorder_uid: string;
	author?: EncounterPersonSummary | null;
	recorder?: EncounterPersonSummary | null;
	title: string | null;
	state: 'draft' | 'final' | 'discarded';
	version: number;
	finalized_at: string | null;
	finalized_by_uid: string | null;
	discarded_at: string | null;
	discarded_by_uid: string | null;
	allowed_actions?: ClinicalNoteAction[];
}

interface ClinicalNoteDetail extends ClinicalNoteSummary {
	body: string;
	discard_reason: string | null;
}

interface ClinicalNoteContent {
	title: string | null;
	body: string;
}

interface ClinicalNoteEligibility {
	can_create: boolean;
	reason: string | null;
}

interface ClinicalNoteReads {
	list: ClinicalNoteSummary[];
	detail: ClinicalNoteDetail;
	eligibility: ClinicalNoteEligibility;
}

type ClinicalNoteAttempt =
	| { operation: 'create'; payload: ClinicalNoteContent; key: string }
	| {
			operation: 'update';
			payload: ClinicalNoteContent & { expected_version: number };
			note: ClinicalNoteDetail;
	  }
	| {
			operation: 'finalize';
			payload: { expected_version: number };
			note: ClinicalNoteDetail;
			key: string;
	  }
	| {
			operation: 'discard';
			payload: { expected_version: number; reason: string };
			note: ClinicalNoteDetail;
	  };
