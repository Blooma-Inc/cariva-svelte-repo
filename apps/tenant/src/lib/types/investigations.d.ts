type InvestigationCatalogueItem = {
	uid: string;
	availability_uid?: string | null;
	revision: number;
	is_active: boolean;
	is_shared?: boolean;
	is_selectable?: boolean;
	availability_revision?: number | null;
	configuration_version?: string | null;
	local_approval?:
		| InvestigationCatalogueApproval
		| InvestigationDevelopmentFixtureProvenance
		| null;
	definition: InvestigationDefinition;
	approval: InvestigationCatalogueApproval | InvestigationDevelopmentFixtureProvenance;
};

type InvestigationCatalogueApproval = {
	approved_by: string;
	approved_at: string;
	source_reference: string;
};

type InvestigationDevelopmentFixtureProvenance = {
	kind: 'development_fixture';
	prepared_by: string;
	source_reference: string;
};

type InvestigationDefinition = {
	code: string;
	version: string;
	system?: 'urn:cariva:investigation-test';
	display: string;
	category: InvestigationChoice;
	specimen_required: boolean;
	specimen_types?: Array<InvestigationChoice>;
	collection_instructions?: string | null;
	components: Array<InvestigationComponentDefinition>;
	loinc?: InvestigationLoincCoding | null;
	experimental?: boolean;
};

type InvestigationChoice = {
	code: string;
	display: string;
};

type InvestigationComponentDefinition = {
	code: string;
	display: string;
	required: boolean;
	value_type: 'quantity' | 'coded' | 'text';
	quantity?: InvestigationQuantityDefinition | null;
	choices?: Array<InvestigationChoice>;
	text_max_length?: number | null;
};

type InvestigationQuantityDefinition = {
	units: Array<InvestigationUnit>;
	decimal_places: number;
	minimum?: string | null;
	maximum?: string | null;
	comparators?: Array<'<' | '<=' | '>' | '>='>;
};

type InvestigationUnit = {
	code: string;
	display: string;
	system: 'http://unitsofmeasure.org' | 'urn:cariva:investigation-unit';
};

type InvestigationLoincCoding = {
	system?: 'http://loinc.org';
	code: string;
	version: string;
	display: string;
	source_sha256: string;
	license_uri?: 'https://loinc.org/license';
	copyright_notice?: string | null;
};

type InvestigationCataloguePage = {
	items: Array<InvestigationCatalogueItem>;
	ready: boolean;
};

type InvestigationOrderItem = {
	uid: string;
	order_number: string;
	tenant_uid: string;
	patient_tenant_link_uid: string;
	patient: InvestigationPatientSummary;
	source_branch_uid: string;
	source_branch_timezone: string;
	source_encounter_uid: string;
	test: InvestigationCatalogueItem;
	indication: string;
	priority: 'routine' | 'urgent';
	collection_instructions: string | null;
	requester: InvestigationAttribution;
	revision: number;
	status: 'ordered' | 'accepted' | 'completed' | 'cancelled' | 'not_performed';
	accepted: InvestigationAttribution | null;
	terminal: InvestigationTerminalChange | null;
	specimen: InvestigationSpecimenItem | null;
	replaces_order_uid: string | null;
	allowed_actions?: Array<string>;
	blocking_reasons?: Record<string, string>;
	report_summary?: InvestigationReportSummary | null;
	historical?: boolean;
};

type InvestigationPatientSummary = {
	uid: string;
	display_name: string;
	patient_no: string;
};

type InvestigationAttribution = {
	actor_uid: string;
	actor_name: string;
	at: string;
};

type InvestigationTerminalChange = {
	actor_uid: string;
	actor_name: string;
	at: string;
	reason: string;
	kind: 'cancelled' | 'unable_to_perform' | 'specimen_rejected';
};

type InvestigationSpecimenItem = {
	uid: string;
	specimen_type: string;
	specimen_display: string;
	collected_at: string;
	collector_uid: string;
	collector_name: string;
	recorder_uid: string;
	recorder_name: string;
	recorded_at: string;
	notes: string | null;
	status: 'available' | 'unsatisfactory';
};

type InvestigationReportSummary = {
	latest_report_uid?: string | null;
	current_valid_report_uid?: string | null;
	version?: number | null;
	status?: 'final' | 'corrected' | 'entered-in-error' | null;
	released_at?: string | null;
	interpretation?: string | null;
	reported_critical?: boolean;
	correction_pending?: boolean;
	result_resolution_required?: boolean;
	any_current_version_reviewed?: boolean;
	current_user_reviewed?: boolean | null;
};

type InvestigationOrderPage = {
	items: Array<InvestigationOrderItem>;
	creation_eligibility?: InvestigationCreationEligibility | null;
};

type InvestigationCreationEligibility = {
	can_create: boolean;
	reason?: string | null;
	credential_verification?: 'not_available';
};

type InvestigationOrderResult = {
	item: InvestigationOrderItem;
	replayed?: boolean;
};

type InvestigationCreateOrder = {
	test_uid: string;
	test_version: string;
	expected_catalogue_revision: number;
	expected_availability_revision?: number | null;
	indication: string;
	priority: 'routine' | 'urgent';
	collection_instructions?: string | null;
	replaces_order_uid?: string | null;
};

type InvestigationCancelOrder = {
	expected_revision: number;
	reason: string;
};

interface InvestigationScope extends VitalsScope {
	linkUid: string;
}

type InvestigationCollectionScope =
	| { kind: 'patient'; tenantUid: string; patientUid: string; linkUid: string }
	| { kind: 'worklist' | 'laboratory'; tenantUid: string; branchUid: string };

interface InvestigationCollectionParams {
	include_terminal?: boolean;
	q: string;
	limit: number;
	offset: number;
	status?: InvestigationOrderItem['status'];
	priority?: 'routine' | 'urgent';
	view?: 'follow_up' | 'pending' | 'unreviewed' | 'unresolved' | 'critical' | 'all';
}

interface InvestigationModalContext extends InvestigationContext {
	patientName: string;
	encounterNo: string;
	timezone: string;
	order?: InvestigationOrderItem;
}

interface InvestigationContext extends InvestigationScope {
	session: string;
	mode: 'create' | 'cancel';
}

type InvestigationAttempt =
	| {
			operation: 'create';
			key: string;
			payload: InvestigationCreateOrder;
			catalogue: InvestigationCatalogueItem;
			eligibility: InvestigationCreationEligibility;
	  }
	| {
			operation: 'cancel';
			key: string;
			payload: InvestigationCancelOrder;
			order: InvestigationOrderItem;
	  };

type InvestigationReportItem = {
	uid: string;
	order_uid: string;
	version: number;
	revision: number;
	status: 'draft' | 'final' | 'corrected' | 'entered-in-error';
	content: InvestigationReportContentOutput;
	components: Array<InvestigationReportComponent>;
	performer: InvestigationAttribution;
	author: InvestigationAttribution;
	recorded_by: InvestigationAttribution;
	released_by: InvestigationAttribution | null;
	withdrawal: InvestigationReportWithdrawal | null;
	correction_reason: string | null;
	supersedes_report_uid: string | null;
	superseded_by_report_uid: string | null;
	is_released: boolean;
	is_current: boolean | null;
	reported_critical: boolean;
	reviews?: Array<InvestigationReviewItem>;
	current_user_reviewed: boolean | null;
	allowed_actions?: Array<string>;
	blocking_reasons?: Record<string, string>;
};

type InvestigationReportContentOutput = {
	specimen_uid?: string | null;
	performed_at: string;
	performer_uid: string;
	performer_attested: true;
	performed_in_source_branch: true;
	performing_laboratory: string;
	components?: Array<InvestigationComponentResultOutput>;
	conclusion?: string | null;
	interpretation?:
		| 'unknown'
		| 'not_assessed'
		| 'normal'
		| 'abnormal'
		| 'high'
		| 'low'
		| 'critical'
		| 'indeterminate';
};

type InvestigationComponentResultOutput = {
	component_code: string;
	quantity?: InvestigationQuantityValueOutput | null;
	coded_value?: string | null;
	text_value?: string | null;
	data_absent_reason?:
		| 'unknown'
		| 'not-asked'
		| 'not-performed'
		| 'error'
		| 'masked'
		| 'not-applicable'
		| null;
	reference_interval: InvestigationReferenceIntervalOutput;
	interpretation?:
		| 'unknown'
		| 'not_assessed'
		| 'normal'
		| 'abnormal'
		| 'high'
		| 'low'
		| 'critical'
		| 'indeterminate';
};

type InvestigationQuantityValueOutput = {
	value: string;
	unit: InvestigationUnit;
	comparator?: '<' | '<=' | '>' | '>=' | null;
};

type InvestigationReferenceIntervalOutput = {
	state: 'unavailable' | 'provided';
	low?: string | null;
	high?: string | null;
	unit?: InvestigationUnit | null;
	text?: string | null;
	applicability?: string | null;
	method?: string | null;
};

type InvestigationReportComponent = {
	definition: InvestigationComponentDefinition;
	result: InvestigationComponentResultOutput | null;
};

type InvestigationReportWithdrawal = {
	actor_uid: string;
	actor_name: string;
	at: string;
	reason: string;
};

type InvestigationReviewItem = {
	uid: string;
	order_uid: string;
	report_uid: string;
	report_version: number;
	reviewer: InvestigationAttribution;
	follow_up_note: string | null;
};

type InvestigationReportResult = {
	order: InvestigationOrderItem;
	report: InvestigationReportItem;
	review?: InvestigationReviewItem | null;
	replayed?: boolean;
};

type InvestigationReportContentInput = {
	specimen_uid?: string | null;
	performed_at: string;
	performer_uid: string;
	performer_attested: true;
	performed_in_source_branch: true;
	performing_laboratory: string;
	components?: Array<InvestigationComponentResultInput>;
	conclusion?: string | null;
	interpretation?:
		| 'unknown'
		| 'not_assessed'
		| 'normal'
		| 'abnormal'
		| 'high'
		| 'low'
		| 'critical'
		| 'indeterminate';
};

type InvestigationComponentResultInput = {
	component_code: string;
	quantity?: InvestigationQuantityValueInput | null;
	coded_value?: string | null;
	text_value?: string | null;
	data_absent_reason?:
		| 'unknown'
		| 'not-asked'
		| 'not-performed'
		| 'error'
		| 'masked'
		| 'not-applicable'
		| null;
	reference_interval: InvestigationReferenceIntervalInput;
	interpretation?:
		| 'unknown'
		| 'not_assessed'
		| 'normal'
		| 'abnormal'
		| 'high'
		| 'low'
		| 'critical'
		| 'indeterminate';
};

type InvestigationQuantityValueInput = {
	value: number | string;
	unit: InvestigationUnit;
	comparator?: '<' | '<=' | '>' | '>=' | null;
};

type InvestigationReferenceIntervalInput = {
	state: 'unavailable' | 'provided';
	low?: number | string | null;
	high?: number | string | null;
	unit?: InvestigationUnit | null;
	text?: string | null;
	applicability?: string | null;
	method?: string | null;
};

type InvestigationCollectSpecimen = {
	expected_revision: number;
	specimen_type: string;
	collected_at: string;
	collected_by_self: boolean;
	collector_uid?: string | null;
	notes?: string | null;
};

type InvestigationNotPerformed = {
	expected_revision: number;
	reason: string;
	kind: 'unable_to_perform' | 'specimen_rejected';
};

type InvestigationCreateReport = {
	expected_order_revision: number;
	content: InvestigationReportContentInput;
};

type InvestigationUpdateReport = {
	expected_order_revision: number;
	expected_report_revision: number;
	content: InvestigationReportContentInput;
};

type InvestigationReportRevision = {
	expected_order_revision: number;
	expected_report_revision: number;
};

type InvestigationReportReason = {
	expected_order_revision: number;
	expected_report_revision: number;
	reason: string;
};

type InvestigationReviewReport = {
	expected_order_revision: number;
	expected_report_revision: number;
	follow_up_note?: string | null;
};

type InvestigationCareAction =
	| 'accept'
	| 'collect'
	| 'not_performed'
	| 'draft_create'
	| 'draft_update'
	| 'report_release'
	| 'report_correct'
	| 'report_withdraw'
	| 'report_review';
interface InvestigationCareContext extends InvestigationScope {
	orderUid: string;
	session: string;
}
interface InvestigationCareAttempt {
	action: InvestigationCareAction;
	key: string;
	order: InvestigationOrderItem;
	report?: InvestigationReportItem;
	payload:
		| InvestigationCollectSpecimen
		| InvestigationNotPerformed
		| InvestigationCreateReport
		| InvestigationUpdateReport
		| InvestigationReportRevision
		| InvestigationReportReason
		| InvestigationReviewReport
		| { expected_revision: number };
}
