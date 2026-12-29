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
	PrescribeBatchSchema,
	CancelPrescriptionSchema,
	CorrectPrescriptionSchema,
	StopPrescriptionSchema,
	PrescriptionBatchResultSchema,
	PrescriptionResultSchema
} from '$lib/validators/prescriptions';
import server from './index';
const actions = {
	cancel: { path: 'cancel', status: 'cancelled', schema: CancelPrescriptionSchema },
	stop: { path: 'stop', status: 'stopped', schema: StopPrescriptionSchema },
	entered_in_error: {
		path: 'entered-in-error',
		status: 'entered-in-error',
		schema: CorrectPrescriptionSchema
	}
};
function normalizedDose(value: string) {
	return value
		.replace(/^0+(?=\d)/, '')
		.replace(/(\.\d*?)0+$/, '$1')
		.replace(/\.$/, '');
}
function matchesLine(line: PrescriptionLine, item: PrescriptionItem) {
	return (
		item.medication.uid === line.medication_uid &&
		item.medication.version === line.medication_version &&
		(item.medication.matched_alias ?? undefined) === line.matched_alias &&
		!!item.give_on_site === !!line.give_on_site &&
		normalizedDose(item.dose_value) === normalizedDose(line.dose_value) &&
		item.dose_unit === line.dose_unit &&
		item.route === line.route &&
		sameSchedule(item.schedule, line.schedule) &&
		item.duration_value === line.duration_value &&
		item.duration_unit === line.duration_unit &&
		item.patient_instructions === line.patient_instructions
	);
}
function matchesLines(lines: PrescriptionLine[], items: PrescriptionItem[]) {
	const unmatched = [...items];
	return (
		new Set(items.map((item) => item.uid)).size === lines.length &&
		items.length === lines.length &&
		lines.every((line) => {
			const index = unmatched.findIndex((item) => matchesLine(line, item));
			if (index < 0) return false;
			unmatched.splice(index, 1);
			return true;
		})
	);
}
export async function mutatePrescription(
	scope: PrescriptionScope,
	attempt: PrescriptionAttempt,
	session: string
): Promise<PrescriptionReceipt> {
	const context = { ...scope };
	const allowed = () =>
		session === prescriptionSession(stores) &&
		canAccessPrescriptions(stores, context, attempt.operation) &&
		(attempt.operation === 'create' ||
			canActOnPrescription(stores, context, attempt.item, attempt.operation));
	if (!allowed()) throw new Error('Your prescribing access or session changed.');
	z.uuid().parse(attempt.key);
	const actor = noteActor(stores);
	const post = async <T>(path: string, payload: object) =>
		(
			await server.post<CarivaServerResp<T>>(
				`${prescriptions.read(context, 'list').path}${path}`,
				payload,
				{ headers: { 'Idempotency-Key': attempt.key } }
			)
		).data.data;
	let receipt: PrescriptionReceipt, verified: boolean;
	if (attempt.operation === 'create') {
		const payload = PrescribeBatchSchema.parse(attempt.payload);
		const result = PrescriptionBatchResultSchema.parse(await post('/batch', payload));
		receipt = { items: result.items, replayed: !!result.replayed };
		verified =
			matchesLines(payload.items, result.items) &&
			result.items.every(
				(item) =>
					item.group_uid === result.group_uid &&
					item.prescriber_uid === actor &&
					item.allergy_acknowledged_by_uid === actor &&
					item.allergy_list_revision === payload.allergy_list_revision
			);
	} else {
		const { path, status, schema } = actions[attempt.operation];
		const payload = schema.parse(attempt.payload);
		const { item, replayed } = PrescriptionResultSchema.parse(
			await post(`/${attempt.item.uid}/${path}`, payload)
		);
		receipt = { items: [item], replayed: !!replayed };
		verified =
			item.uid === attempt.item.uid &&
			item.revision > payload.expected_revision &&
			item.status === status &&
			item.status_changed_by_uid === actor &&
			item.status_reason === payload.reason &&
			(attempt.operation !== 'cancel' || !!item.no_administrations_confirmed);
	}
	if (!allowed() || !verified || !receipt.items.every((item) => matchesPrescription(item, context)))
		throw new Error(
			'The prescription receipt could not be verified. Retry the same request before recording another order.'
		);
	return receipt;
}
