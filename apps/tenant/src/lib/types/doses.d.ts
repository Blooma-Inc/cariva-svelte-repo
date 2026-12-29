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

interface DoseContext extends DoseScope {
	timezone: string;
	session: string;
	outcome: DoseOutcome;
	item: DoseItem;
}

type DoseAttempt = { key: string } & (
	| {
			operation: 'record';
			encounterUid: string;
			prescriptionUid: string;
			payload: RecordDosePayload;
	  }
	| { operation: 'correct'; item: DoseRecord; payload: CorrectDosePayload }
);
