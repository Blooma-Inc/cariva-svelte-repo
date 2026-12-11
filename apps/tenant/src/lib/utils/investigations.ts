import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { encounterBranch, encounterViewer } from './encounter-workspace';
import { sameNoteScope } from './clinical-notes';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const grants = [
	PERMISSIONS.INVESTIGATIONS_REVIEW,
	PERMISSIONS.LABORATORY_READ,
	PERMISSIONS.LABORATORY_PROCESS,
	PERMISSIONS.LABORATORY_RESULTS_RECORD,
	PERMISSIONS.LABORATORY_RESULTS_RELEASE,
	PERMISSIONS.LABORATORY_RESULTS_CORRECT,
	PERMISSIONS.INVESTIGATIONS_READ,
	PERMISSIONS.INVESTIGATIONS_CREATE,
	PERMISSIONS.INVESTIGATIONS_CANCEL,
	PERMISSIONS.PATIENTS_READ,
	PERMISSIONS.ENCOUNTERS_READ
];

export function investigationSession(root: Context) {
	return root.AuthStore.sessionKey && encounterViewer(root)
		? JSON.stringify([
				root.AuthStore.sessionKey,
				encounterViewer(root),
				root.AppStore.currentTenant.uid,
				root.AuthStore.user.role?.code,
				encounterBranch(root)?.branch_uid,
				...grants.map((permission) => root.PermissionStore.can(permission))
			])
		: '';
}

export function canReadInvestigationCatalogue(root: Context) {
	return Boolean(
		investigationSession(root) &&
		root.AppStore.currentTenant.uid &&
		root.PermissionStore.can(PERMISSIONS.INVESTIGATIONS_READ)
	);
}

export function canAccessInvestigations(
	root: Context,
	scope: InvestigationScope,
	operation: 'read' | 'detail' | 'create' | 'cancel' = 'read'
) {
	const patientRead = root.PermissionStore.can(PERMISSIONS.PATIENTS_READ);
	const encounterRead = root.PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ);
	return Boolean(
		canReadInvestigationCatalogue(root) &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		scope.patientUid &&
		scope.linkUid &&
		scope.encounterUid &&
		scope.branchUid &&
		(operation === 'detail'
			? patientRead
			: encounterBranch(root)?.branch_uid === scope.branchUid &&
				(operation === 'read'
					? encounterRead
					: patientRead &&
						(operation === 'create'
							? encounterRead && root.PermissionStore.can(PERMISSIONS.INVESTIGATIONS_CREATE)
							: root.PermissionStore.can(PERMISSIONS.INVESTIGATIONS_CANCEL))))
	);
}

export const sameInvestigationScope = sameNoteScope;

export function canReadInvestigationHistory(root: Context) {
	return canReadInvestigationCatalogue(root) && root.PermissionStore.can(PERMISSIONS.PATIENTS_READ);
}

export function canReadInvestigationWorklist(root: Context) {
	return Boolean(
		canReadInvestigationHistory(root) &&
		encounterBranch(root) &&
		['psychiatrist', 'medical_officer', 'psychologist', 'nurse'].includes(
			root.AuthStore.user.role?.code ?? ''
		)
	);
}

export function canReadInvestigationCollection(root: Context, scope: InvestigationCollectionScope) {
	return Boolean(
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		canReadInvestigationHistory(root) &&
		(scope.kind === 'patient'
			? scope.patientUid && scope.linkUid
			: (scope.kind === 'laboratory'
					? canReadLaboratory(root)
					: canReadInvestigationWorklist(root)) &&
				encounterBranch(root)?.branch_uid === scope.branchUid)
	);
}

export function matchesInvestigation(item: InvestigationOrderItem, scope: InvestigationScope) {
	return Boolean(
		item?.uid &&
		item.tenant_uid === scope.tenantUid &&
		item.source_branch_uid === scope.branchUid &&
		item.source_encounter_uid === scope.encounterUid &&
		item.patient?.uid === scope.patientUid &&
		item.patient_tenant_link_uid === scope.linkUid &&
		Number.isInteger(item.revision) &&
		item.revision > 0
	);
}

export function canCancelInvestigation(
	root: Context,
	scope: InvestigationScope,
	item: InvestigationOrderItem
) {
	return Boolean(
		canAccessInvestigations(root, scope, 'cancel') &&
		matchesInvestigation(item, scope) &&
		!item.historical &&
		item.status === 'ordered' &&
		!item.specimen &&
		!item.report_summary?.latest_report_uid &&
		item.allowed_actions?.includes('cancel')
	);
}

export function isLaboratoryActor(root: Context) {
	return Boolean(
		canReadInvestigationHistory(root) &&
		encounterBranch(root) &&
		root.AuthStore.user.role?.code === 'lab_technician'
	);
}
export function canReadLaboratory(root: Context) {
	return isLaboratoryActor(root) && root.PermissionStore.can(PERMISSIONS.LABORATORY_READ);
}
export function canReadPrivateReports(root: Context, branch: string) {
	return Boolean(
		isLaboratoryActor(root) &&
		encounterBranch(root)?.branch_uid === branch &&
		[
			PERMISSIONS.LABORATORY_RESULTS_RECORD,
			PERMISSIONS.LABORATORY_RESULTS_RELEASE,
			PERMISSIONS.LABORATORY_RESULTS_CORRECT
		].some((permission) => root.PermissionStore.can(permission))
	);
}
export const investigationCareGrants = {
	accept: PERMISSIONS.LABORATORY_PROCESS,
	collect: PERMISSIONS.LABORATORY_PROCESS,
	not_performed: PERMISSIONS.LABORATORY_PROCESS,
	draft_create: PERMISSIONS.LABORATORY_RESULTS_RECORD,
	draft_update: PERMISSIONS.LABORATORY_RESULTS_RECORD,
	report_release: PERMISSIONS.LABORATORY_RESULTS_RELEASE,
	report_correct: PERMISSIONS.LABORATORY_RESULTS_CORRECT,
	report_withdraw: PERMISSIONS.LABORATORY_RESULTS_CORRECT,
	report_review: PERMISSIONS.INVESTIGATIONS_REVIEW
};
export function canActOnInvestigationCare(
	root: Context,
	context: InvestigationCareContext,
	order: InvestigationOrderItem,
	action: InvestigationCareAction,
	report?: InvestigationReportItem
) {
	const reportAction = [
		'draft_update',
		'report_release',
		'report_correct',
		'report_withdraw',
		'report_review'
	].includes(action);
	return Boolean(
		canAccessInvestigations(root, context, 'detail') &&
		context.orderUid === order.uid &&
		matchesInvestigation(order, context) &&
		encounterBranch(root)?.branch_uid === context.branchUid &&
		!order.historical &&
		(action === 'report_review' ? canReadInvestigationWorklist(root) : isLaboratoryActor(root)) &&
		root.PermissionStore.can(investigationCareGrants[action]) &&
		(!(['draft_update', 'report_release'].includes(action) && report?.supersedes_report_uid) ||
			root.PermissionStore.can(PERMISSIONS.LABORATORY_RESULTS_CORRECT)) &&
		validInvestigationCareState(order, action, report) &&
		(reportAction
			? report?.order_uid === order.uid && report.allowed_actions?.includes(action)
			: order.allowed_actions?.includes(action))
	);
}
export const investigationCareLabels: Record<InvestigationCareAction, string> = {
	accept: 'Accept order',
	collect: 'Record specimen',
	not_performed: 'Record non-performance',
	draft_create: 'Record results',
	draft_update: 'Edit result draft',
	report_release: 'Release report',
	report_correct: 'Start correction',
	report_withdraw: 'Mark report entered in error',
	report_review: 'Acknowledge report review'
};

export function validInvestigationCareState(
	order: InvestigationOrderItem,
	action: InvestigationCareAction,
	report?: InvestigationReportItem
) {
	if (action === 'accept') return order.status === 'ordered' && !order.specimen;
	if (action === 'collect')
		return (
			order.status === 'accepted' && order.test.definition.specimen_required && !order.specimen
		);
	if (action === 'not_performed') return ['ordered', 'accepted'].includes(order.status);
	if (action === 'draft_create') return order.status === 'accepted';
	if (!report || !['accepted', 'completed'].includes(order.status)) return false;
	if (action === 'draft_update' || action === 'report_release')
		return report.status === 'draft' && !report.is_released;
	if (action === 'report_correct') return report.is_released && report.status !== 'draft';
	return (
		report.is_released && !!report.is_current && ['final', 'corrected'].includes(report.status)
	);
}
