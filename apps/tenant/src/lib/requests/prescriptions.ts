import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { prescriptions } from '$lib/hooks/prescriptions/fetch-key-factory';
import {
	canAccessPrescriptions,
	canActOnPrescription,
	matchesPrescription,
	prescriptionSession
} from '$lib/utils/prescriptions';
import { sameSchedule } from '$lib/utils/prescription-schedule';
import { noteActor } from '$lib/utils/clinical-notes';
import {
	PrescribeSchema,
	CancelPrescriptionSchema,
	CorrectPrescriptionSchema,
	PrescriptionResultSchema
} from '$lib/validators/prescriptions';
import server from './index';
function normalizedDose(value: string) {
	return value
		.replace(/^0+(?=\d)/, '')
		.replace(/(\.\d*?)0+$/, '$1')
		.replace(/\.$/, '');
}
export async function mutatePrescription(
	scope: PrescriptionScope,
	attempt: PrescriptionAttempt,
	session: string
) {
	const context = { ...scope };
	const allowed = () =>
		session === prescriptionSession(stores) &&
		canAccessPrescriptions(stores, context, attempt.operation) &&
		(attempt.operation === 'create' ||
			canActOnPrescription(stores, context, attempt.item, attempt.operation));
	if (!allowed()) throw new Error('Your prescribing access or session changed.');
	z.uuid().parse(attempt.key);
	const payload =
		attempt.operation === 'create'
			? PrescribeSchema.parse(attempt.payload)
			: attempt.operation === 'cancel'
				? CancelPrescriptionSchema.parse(attempt.payload)
				: CorrectPrescriptionSchema.parse(attempt.payload);
	const base = prescriptions.read(context, 'list').path;
	const path =
		attempt.operation === 'create'
			? base
			: `${base}/${attempt.item.uid}/${attempt.operation === 'cancel' ? 'cancel' : 'entered-in-error'}`;
	const result = PrescriptionResultSchema.parse(
		(
			await server.post<CarivaServerResp<PrescriptionResult>>(path, payload, {
				headers: { 'Idempotency-Key': attempt.key }
			})
		).data.data
	);
	const item = result.item;
	if (
		!allowed() ||
		!matchesPrescription(item, context) ||
		(attempt.operation === 'create'
			? item.prescriber_uid !== noteActor(stores) ||
				item.medication.uid !== attempt.payload.medication_uid ||
				item.medication.version !== attempt.payload.medication_version ||
				normalizedDose(item.dose_value) !== normalizedDose(attempt.payload.dose_value) ||
				item.dose_unit !== attempt.payload.dose_unit ||
				item.route !== attempt.payload.route ||
				!sameSchedule(item.schedule, attempt.payload.schedule) ||
				item.duration_value !== attempt.payload.duration_value ||
				item.duration_unit !== attempt.payload.duration_unit ||
				item.patient_instructions !== attempt.payload.patient_instructions ||
				item.allergy_list_revision !== attempt.payload.allergy_list_revision ||
				item.allergy_acknowledged_by_uid !== noteActor(stores)
			: item.uid !== attempt.item.uid ||
				item.revision <= attempt.payload.expected_revision ||
				item.status_changed_by_uid !== noteActor(stores) ||
				item.status_reason !== attempt.payload.reason.trim() ||
				(attempt.operation === 'cancel' && !item.no_administrations_confirmed) ||
				item.status !== (attempt.operation === 'cancel' ? 'cancelled' : 'entered-in-error'))
	)
		throw new Error(
			'The prescription receipt could not be verified. Retry the same request before recording another order.'
		);
	return result;
}
