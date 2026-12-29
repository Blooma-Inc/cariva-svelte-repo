import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { doses } from '$lib/hooks/doses/fetch-key-factory';
import { noteActor } from '$lib/utils/clinical-notes';
import { canCorrectDose, canRecordDoses, doseSession } from '$lib/utils/doses';
import {
	CorrectDoseResultSchema,
	CorrectDoseSchema,
	RecordDoseResultSchema,
	RecordDoseSchema
} from '$lib/validators/doses';
import server from './index';

function matchesEntry(item: DoseRecord, payload: RecordDosePayload, actor: string) {
	const instant = (value: string | null) => (value ? Date.parse(value) : null);
	return (
		item.status === 'recorded' &&
		item.performer_uid === actor &&
		item.outcome === payload.outcome &&
		instant(item.scheduled_for) === instant(payload.scheduled_for) &&
		Math.abs(Date.parse(item.occurred_at) - Date.parse(payload.occurred_at)) < 1000 &&
		(payload.outcome !== 'given' || Number(item.dose_value) === Number(payload.dose_value))
	);
}
export async function mutateDose(
	scope: DoseScope,
	attempt: DoseAttempt,
	session: string
): Promise<DoseRecord> {
	const replacing = attempt.operation === 'record' || !!attempt.payload.replacement;
	const allowed = () =>
		session === doseSession(stores) &&
		(!replacing || canRecordDoses(stores, scope)) &&
		(attempt.operation === 'record' || canCorrectDose(stores, scope, attempt.item));
	if (!allowed()) throw new Error('Your medication access or session changed.');
	const actor = noteActor(stores);
	const post = async (payload: object) =>
		(
			await server.post<CarivaServerResp<unknown>>(doses.mutation(scope, attempt), payload, {
				headers: { 'Idempotency-Key': z.uuid().parse(attempt.key) }
			})
		).data.data;
	let item: DoseRecord, verified: boolean;
	if (attempt.operation === 'record') {
		const payload = RecordDoseSchema.parse(attempt.payload);
		item = RecordDoseResultSchema.parse(await post(payload)).item;
		verified =
			item.prescription_uid === attempt.prescriptionUid && matchesEntry(item, payload, actor);
	} else {
		const payload = CorrectDoseSchema.parse(attempt.payload);
		const result = CorrectDoseResultSchema.parse(await post(payload));
		item = result.item;
		verified =
			item.uid === attempt.item.uid &&
			item.status === 'entered_in_error' &&
			item.revision > payload.expected_revision &&
			(payload.replacement
				? !!result.replacement && matchesEntry(result.replacement, payload.replacement, actor)
				: !result.replacement);
	}
	if (!allowed() || !verified)
		throw new Error('The saved entry could not be checked. Try the same request again.');
	return item;
}
