import { z } from 'zod';
import { noteActor } from '$lib/utils/clinical-notes';
import { stores } from '$lib/store/index.svelte';
import { diagnoses } from '$lib/hooks/diagnoses/fetch-key-factory';
import {
	canAccessDiagnoses,
	canActOnDiagnosis,
	diagnosisSession,
	matchesDiagnosis
} from '$lib/utils/diagnoses';
import {
	DiagnosisSchema,
	DiagnosisUpdateSchema,
	DiagnosisCorrectionSchema
} from '$lib/validators/diagnoses';
import server from './index';
export async function mutateDiagnosis(
	scope: DiagnosisScope,
	attempt: DiagnosisAttempt,
	session: string
) {
	const context = { ...scope };
	const allowed = () =>
		session === diagnosisSession(stores) &&
		canAccessDiagnoses(stores, context, attempt.operation) &&
		(attempt.operation === 'create' ||
			canActOnDiagnosis(stores, context, attempt.diagnosis, attempt.operation));
	if (!allowed()) throw new Error('Your diagnosis access or session changed.');
	const base = diagnoses.list(context).path;
	let item: DiagnosisItem;
	if (attempt.operation === 'create') {
		z.uuid().parse(attempt.key);
		const payload = DiagnosisSchema.parse(attempt.payload);
		item = (
			await server.post<CarivaServerResp<DiagnosisItem>>(base, payload, {
				headers: { 'Idempotency-Key': attempt.key }
			})
		).data.data;
	} else {
		const path = `${base}/${attempt.diagnosis.uid}`;
		const payload =
			attempt.operation === 'update'
				? DiagnosisUpdateSchema.parse(attempt.payload)
				: DiagnosisCorrectionSchema.parse(attempt.payload);
		const result = (
			attempt.operation === 'update'
				? await server.patch<CarivaServerResp<DiagnosisMutationResult>>(path, payload)
				: await server.post<CarivaServerResp<DiagnosisMutationResult>>(
						`${path}/entered-in-error`,
						payload
					)
		).data.data;
		if (
			!Array.isArray(result.affected_relationships) ||
			result.affected_relationships.some(
				(link) =>
					!link.diagnosis_uid ||
					!link.encounter_diagnosis_uid ||
					!Number.isInteger(link.relationship_revision) ||
					link.relationship_revision < 1 ||
					!['primary', 'secondary'].includes(link.priority)
			)
		)
			throw new Error(
				'The diagnosis relationship receipt could not be verified. Refresh before making further changes.'
			);
		item = result.diagnosis;
	}
	if (
		!allowed() ||
		!matchesDiagnosis(item, context) ||
		(attempt.operation === 'create' && item.author_uid !== noteActor(stores)) ||
		(attempt.operation !== 'create' &&
			(item.uid !== attempt.diagnosis.uid ||
				item.author_uid !== attempt.diagnosis.author_uid ||
				item.encounter_diagnosis_uid !== attempt.diagnosis.encounter_diagnosis_uid)) ||
		(attempt.operation === 'entered_in_error' && item.verification_status !== 'entered-in-error')
	)
		throw new Error('The diagnosis receipt does not match this authorized encounter session.');
	return item;
}
