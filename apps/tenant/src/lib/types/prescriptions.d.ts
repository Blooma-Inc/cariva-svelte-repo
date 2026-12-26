type PrescriptionCoding = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionCodingSchema
>;
type PrescriptionIngredient = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionIngredientSchema
>;
type PrescriptionCatalogueItem = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionCatalogueItemSchema
>;
type PrescriptionCataloguePage = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionCataloguePageSchema
>;
type PrescribingOption = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescribingOptionSchema
>;
type PrescribingOptions = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescribingOptionsSchema
>;
type ScheduleShortcut = import('zod').infer<
	typeof import('$lib/validators/prescriptions').ScheduleShortcutSchema
>;
type PrescriptionSchedule = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionScheduleSchema
>;
type PrescriptionDraft = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionDraftSchema
>;
type PrescriptionLine = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionLineSchema
>;
type PrescriptionEligibility = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionEligibilitySchema
>;
type PrescribingContext = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescribingContextSchema
>;
type PrescriptionItem = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionItemSchema
>;
type PrescriptionPage = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionPageSchema
>;
type PrescriptionResult = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescriptionResultSchema
>;

type PrescriptionAction = 'cancel' | 'stop' | 'entered_in_error';
type PrescriptionScope = DiagnosisScope;
interface PrescriptionContext extends PrescriptionScope {
	patientName: string;
	encounterNo: string;
	timezone: string;
	session: string;
	inpatient: boolean;
	mode: 'create' | PrescriptionAction | 'view';
	item?: PrescriptionItem;
}
type PrescriptionBatchPayload = import('zod').infer<
	typeof import('$lib/validators/prescriptions').PrescribeBatchSchema
>;
interface PrescriptionEntry {
	id: string;
	name: string;
	draft: PrescriptionDraft;
	line: PrescriptionLine;
}
interface PrescriptionLineProblem {
	index: number | null;
	message: string;
}
interface PrescriptionReceipt {
	items: PrescriptionItem[];
	replayed: boolean;
}
type PrescriptionAttempt = { key: string } & (
	| { operation: 'create'; payload: PrescriptionBatchPayload }
	| {
			operation: PrescriptionAction;
			item: PrescriptionItem;
			payload: { expected_revision: number; reason: string; no_administrations_occurred?: true };
	  }
);
