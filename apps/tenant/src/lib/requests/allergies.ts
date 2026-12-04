import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { allergies } from '$lib/hooks/allergies/fetch-key-factory';
import { allergySession, canWriteAllergies, matchesAllergy } from '$lib/utils/allergies';
import {
	CreateAllergySchema,
	UpdateAllergySchema,
	CorrectAllergySchema,
	ReviewAllergiesSchema,
	AllergyMutationResultSchema
} from '$lib/validators/allergies';
import server from './index';

export function allergyPayload(attempt: AllergyAttempt) {
	const payload =
		attempt.operation === 'create'
			? CreateAllergySchema.parse(attempt.payload)
			: attempt.operation === 'review'
				? ReviewAllergiesSchema.parse(attempt.payload)
				: attempt.operation === 'update'
					? UpdateAllergySchema.parse(attempt.payload)
					: CorrectAllergySchema.parse(attempt.payload);
	if (
		'onset_date' in payload &&
		payload.onset_date &&
		'onset_text' in payload &&
		payload.onset_text
	)
		throw new Error('Choose an onset date or approximate onset, not both.');
	if ('substance' in payload && !payload.substance?.trim()) throw new Error('Enter the substance.');
	if (attempt.operation === 'update') {
		const p = payload as UpdateAllergy;
		if (
			Object.keys(p).filter(
				(k) => !['expected_revision', 'expected_list_revision', 'reason'].includes(k)
			).length === 0
		)
			throw new Error('There are no changes to save.');
		if (
			((p.clinical_status && p.clinical_status !== attempt.item.clinical_status) ||
				(p.verification_status && p.verification_status !== attempt.item.verification_status)) &&
			!p.reason?.trim()
		)
			throw new Error('Explain the clinical status or verification change.');
	}
	if (attempt.operation === 'entered_in_error' && !(payload as CorrectAllergy).reason.trim())
		throw new Error('Explain why this entry was recorded in error.');
	return payload;
}
export async function mutateAllergy(
	scope: AllergyEncounterScope,
	attempt: AllergyAttempt,
	session: string
) {
	const allowed = () =>
		session === allergySession(stores) &&
		canWriteAllergies(stores, scope, attempt.operation) &&
		(!('item' in attempt) ||
			(matchesAllergy(attempt.item, scope) &&
				attempt.item.verification_status !== 'entered-in-error'));
	if (!allowed()) throw new Error('Your allergy access or session changed.');
	const payload = allergyPayload(attempt);
	const path = allergies.write(scope, attempt.operation, 'item' in attempt ? attempt.item.uid : '');
	if ('key' in attempt) z.uuid().parse(attempt.key);
	const response =
		attempt.operation === 'update'
			? await server.patch<CarivaServerResp<AllergyMutationResult>>(path, payload)
			: await server.post<CarivaServerResp<AllergyMutationResult>>(
					path,
					payload,
					'key' in attempt ? { headers: { 'Idempotency-Key': attempt.key } } : undefined
				);
	const result = AllergyMutationResultSchema.parse(response.data.data);
	if (
		!allowed() ||
		(result.item && !matchesAllergy(result.item, scope)) ||
		(result.review && !matchesAllergy(result.review, scope)) ||
		(result.summary.last_review && !matchesAllergy(result.summary.last_review, scope)) ||
		result.list_revision !== result.summary.list_revision
	)
		throw new Error('The allergy receipt could not be verified. Review the refreshed list.');
	if (
		attempt.operation === 'review'
			? !result.review ||
				result.review.operation !== 'review' ||
				result.review.encounter_uid !== scope.encounterUid ||
				result.review.branch_uid !== scope.branchUid ||
				result.review.finding !== attempt.payload.finding
			: !result.item ||
				(attempt.operation === 'create' &&
					(result.item.source_encounter_uid !== scope.encounterUid ||
						result.item.source_branch_uid !== scope.branchUid)) ||
				('item' in attempt &&
					(result.item.uid !== attempt.item.uid ||
						result.item.source_encounter_uid !== attempt.item.source_encounter_uid ||
						result.item.source_branch_uid !== attempt.item.source_branch_uid ||
						result.item.recorder_uid !== attempt.item.recorder_uid))
	)
		throw new Error('The allergy receipt does not match this operation.');
	if (
		attempt.operation === 'entered_in_error' &&
		result.item?.verification_status !== 'entered-in-error'
	)
		throw new Error('The correction could not be verified.');
	return result;
}
