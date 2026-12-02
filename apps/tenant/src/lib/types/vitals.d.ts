type VitalMeasurement =
	| 'systolic_bp'
	| 'diastolic_bp'
	| 'pulse_rate'
	| 'respiratory_rate'
	| 'temperature_c'
	| 'spo2_percent'
	| 'weight_kg'
	| 'height_cm';

interface VitalsScope {
	tenantUid: string;
	branchUid: string;
	encounterUid: string;
	patientUid: string;
}

interface VitalsFormContext extends VitalsScope {
	patientName: string;
	encounterNo: string;
	timezone: string;
	session: string;
}

type RecordVitalsPayload = {
	measured_at: string;
	performer_uid?: string | null;
} & Partial<Record<VitalMeasurement, string | number | null>>;

interface VitalsItem extends BaseItem {
	tenant_uid: string;
	branch_uid: string;
	encounter_uid: string;
	patient_uid: string;
	patient_tenant_link_uid: string;
	measured_at: string;
	recorder_uid: string;
	recorder?: EncounterPersonSummary | null;
	performer_uid: string | null;
	measurements: Partial<Record<VitalMeasurement, string>>;
	observations: Record<string, unknown>[];
	version?: 1;
}

interface VitalsEligibility {
	can_record: boolean;
	reason: string | null;
	earliest_measured_at: string;
	latest_measured_at: string;
}

interface PatientVitalsScope {
	tenantUid: string;
	patientUid: string;
	linkUid: string;
}

interface PatientVitalsItem extends VitalsItem {
	encounter_no: string | null;
	branch: { uid: string; name: string | null; timezone: string | null };
	performer?: EncounterPersonSummary | null;
}

interface PatientVitalsParams {
	limit: number;
	offset: number;
	branch_uid?: string;
}

interface VitalsReadResults {
	list: VitalsItem[];
	eligibility: VitalsEligibility;
	performers: EncounterPersonSummary[];
}
