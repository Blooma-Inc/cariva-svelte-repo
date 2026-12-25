import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import server from './index';
import { investigations } from '$lib/hooks/investigations/fetch-key-factory';
import {
	investigationSession,
	canActOnInvestigationCare,
	matchesInvestigation,
	canReadPrivateReports
} from '$lib/utils/investigations';
import {
	investigationCareSchemas,
	validateInvestigationContent
} from '$lib/validators/investigation-care';
import { InvestigationRefreshError } from '$lib/validators/investigations';
import { noteActor } from '$lib/utils/clinical-notes';

export interface InvestigationCareReceipt {
	order: InvestigationOrderItem;
	report?: InvestigationReportItem;
	replayed?: boolean;
}
export async function mutateInvestigationCare(
	context: InvestigationCareContext,
	input: InvestigationCareAttempt
): Promise<InvestigationCareReceipt> {
	const attempt = structuredClone(input);
	const allowed = () =>
		context.session === investigationSession(stores) &&
		canActOnInvestigationCare(stores, context, attempt.order, attempt.action, attempt.report);
	if (!allowed())
		throw new InvestigationRefreshError(
			'Your investigation action, permission or session changed.'
		);
	z.uuid().parse(attempt.key);
	const payload = investigationCareSchemas[attempt.action].parse(attempt.payload);
	const orderRevision =
		'expected_revision' in payload ? payload.expected_revision : payload.expected_order_revision;
	if (
		orderRevision !== attempt.order.revision ||
		('expected_report_revision' in payload &&
			payload.expected_report_revision !== attempt.report?.revision)
	)
		throw new InvestigationRefreshError('Refresh the order and report revisions before saving.');
	if ('content' in payload) validateInvestigationContent(payload.content, attempt.order);
	if (attempt.action === 'report_release' && attempt.report)
		validateInvestigationContent(attempt.report.content, attempt.order, true);
	let collector: string | null | undefined;
	if (attempt.action === 'collect') {
		const collected = investigationCareSchemas.collect.parse(attempt.payload);
		collector = collected.collected_by_self ? noteActor(stores) : collected.collector_uid;
		if (
			!attempt.order.test.definition.specimen_types?.some(
				(item) => item.code === collected.specimen_type
			) ||
			Date.parse(collected.collected_at) < Date.parse(attempt.order.requester.at)
		)
			throw new InvestigationRefreshError('Check the specimen type and collection time.');
	}

	if (
		attempt.action === 'not_performed' &&
		'kind' in payload &&
		payload.kind === 'specimen_rejected' &&
		!attempt.order.specimen
	)
		throw new InvestigationRefreshError('No recorded specimen is available to reject.');
	const path = investigations.careAction(context, attempt.action, attempt.report?.uid);
	const response = (
		attempt.action === 'draft_update'
			? await server.patch<CarivaServerResp<InvestigationReportResult>>(path, payload, {
					headers: { 'Idempotency-Key': attempt.key }
				})
			: await server.post<CarivaServerResp<InvestigationOrderResult | InvestigationReportResult>>(
					path,
					payload,
					{ headers: { 'Idempotency-Key': attempt.key } }
				)
	).data.data;
	const order = 'item' in response ? response.item : response.order;
	const report = 'report' in response ? response.report : undefined;
	const outcomeMatches =
		attempt.action === 'accept'
			? order.status === 'accepted'
			: attempt.action === 'collect'
				? order.status === 'accepted' && order.specimen?.collector_uid === collector
				: attempt.action === 'not_performed'
					? order.status === 'not_performed'
					: ['draft_create', 'draft_update', 'report_correct'].includes(attempt.action)
						? report?.status === 'draft' && !report.is_released
						: attempt.action === 'report_release'
							? order.status === 'completed' &&
								!!report?.is_released &&
								['final', 'corrected'].includes(report.status)
							: attempt.action === 'report_withdraw'
								? report?.status === 'entered-in-error'
								: 'review' in response &&
									response.review?.report_uid === attempt.report?.uid &&
									response.review?.reviewer.actor_uid === noteActor(stores);
	if (
		!outcomeMatches ||
		!allowed() ||
		!matchesInvestigation(order, context) ||
		order.uid !== context.orderUid ||
		((attempt.action.startsWith('report_') || attempt.action.startsWith('draft_')) &&
			(!report ||
				report.order_uid !== context.orderUid ||
				!report.uid ||
				!Number.isInteger(report.revision) ||
				report.revision < 1 ||
				(!report.is_released && !canReadPrivateReports(stores, context.branchUid)))) ||
		(attempt.report &&
			!['report_correct'].includes(attempt.action) &&
			report?.uid !== attempt.report.uid)
	)
		throw new Error('The saved receipt does not match this authorized investigation session.');
	return { order, report, replayed: response.replayed };
}
