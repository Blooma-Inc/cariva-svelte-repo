import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { investigations } from '$lib/hooks/investigations/fetch-key-factory';
import {
	canAccessInvestigations,
	canCancelInvestigation,
	investigationSession,
	matchesInvestigation
} from '$lib/utils/investigations';
import {
	InvestigationOrderSchema,
	InvestigationCancelSchema,
	InvestigationRefreshError,
	validateInvestigationSelection
} from '$lib/validators/investigations';
import server from './index';
import { noteActor } from '$lib/utils/clinical-notes';

export async function mutateInvestigation(
	scope: InvestigationScope,
	attempt: InvestigationAttempt,
	session: string,
	replay = false
) {
	const context = { ...scope };
	const request = structuredClone(attempt);
	const allowed = () =>
		session === investigationSession(stores) &&
		canAccessInvestigations(stores, context, request.operation);
	if (!allowed()) throw new Error('Your investigation access or session changed.');
	z.uuid().parse(request.key);
	let path: string;
	let payload: InvestigationCreateOrder | InvestigationCancelOrder;
	if (request.operation === 'create') {
		payload = InvestigationOrderSchema.parse(request.payload);
		validateInvestigationSelection(payload, request.catalogue);
		if (!replay && !request.eligibility.can_create)
			throw new InvestigationRefreshError(
				request.eligibility.reason || 'Investigation ordering is unavailable.'
			);
		path = investigations.list(context).path;
	} else {
		payload = InvestigationCancelSchema.parse(request.payload);
		if (
			!matchesInvestigation(request.order, context) ||
			payload.expected_revision !== request.order.revision ||
			(!replay && !canCancelInvestigation(stores, context, request.order))
		)
			throw new InvestigationRefreshError(
				'This investigation cannot be cancelled. Refresh the order.'
			);
		path = `${investigations.detail(context, request.order.uid).path}/cancel`;
	}
	const result = (
		await server.post<CarivaServerResp<InvestigationOrderResult>>(path, payload, {
			headers: { 'Idempotency-Key': request.key }
		})
	).data.data;
	if (
		!allowed() ||
		!matchesInvestigation(result?.item, context) ||
		(request.operation === 'create' &&
			(result.item.requester.actor_uid !== noteActor(stores) ||
				result.item.test.uid !== request.payload.test_uid ||
				result.item.test.definition.version !== request.payload.test_version)) ||
		(request.operation === 'cancel' &&
			(result.item.uid !== request.order.uid || result.item.status !== 'cancelled'))
	)
		throw new Error('The investigation receipt does not match this authorized encounter session.');
	return result;
}
