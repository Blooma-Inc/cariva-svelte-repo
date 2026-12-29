type DoseRecord = import('zod').infer<typeof import('$lib/validators/doses').DoseRecordSchema>;
type DoseItem = import('zod').infer<typeof import('$lib/validators/doses').DoseItemSchema>;
type DoseDraft = import('zod').infer<typeof import('$lib/validators/doses').DoseDraftSchema>;
type RecordDosePayload = import('zod').infer<
	typeof import('$lib/validators/doses').RecordDoseSchema
>;
type CorrectDosePayload = import('zod').infer<
	typeof import('$lib/validators/doses').CorrectDoseSchema
>;
type DoseOutcome = RecordDosePayload['outcome'];

interface DoseScope {
	tenantUid: string;
	branchUid: string;
}

interface DoseRules {
	ordered: { dose_value: string; dose_unit: string; route: string };
	scheduledFor: string | null;
	mustCheckAllergies: boolean;
	original?: DoseRecord;
}

interface DoseCorrectionContext extends DoseScope {
	patientUid: string;
	patientName: string;
	patientNo: string;
	timezone: string;
	session: string;
	item: DoseRecord;
}

type VisitDose = Pick<
	DoseItem,
	| 'prescription_uid'
	| 'prescription_revision'
	| 'prescription_status'
	| 'encounter_uid'
	| 'medication'
	| 'ordered_dose'
	| 'order_notes'
	| 'scheduled_for'
	| 'state'
	| 'record'
	| 'last_given_at'
	| 'allergies_changed_since_order'
> & {
	patient: Pick<DoseItem['patient'], 'uid' | 'display_name' | 'patient_no'>;
	allergy_summary: Pick<DoseItem['allergy_summary'], 'list_revision'>;
};

type DoseContext = DoseScope & {
	timezone: string;
	session: string;
	outcome: DoseOutcome;
} & ({ visit?: false; item: DoseItem } | { visit: true; item: VisitDose });

type DoseAttempt = { key: string } & (
	| {
			operation: 'record';
			encounterUid: string;
			prescriptionUid: string;
			payload: RecordDosePayload;
	  }
	| { operation: 'correct'; item: DoseRecord; payload: CorrectDosePayload }
);
