import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { admissions } from '$lib/hooks/admissions/fetch-key-factory';
import {
	AdmissionChangedError,
	admissionSession,
	canAccessAdmissions,
	canActOnAdmission,
	matchesAdmission
} from '$lib/utils/admissions';
import { noteActor } from '$lib/utils/clinical-notes';
import {
	AdmissionItemSchema,
	AssignBedSchema,
	CreateAdmissionSchema,
	DischargeAdmissionSchema,
	ReleaseBedSchema
} from '$lib/validators/admissions';
import server from './index';

function attemptAction(attempt: Exclude<AdmissionAttempt, { operation: 'admit' }>) {
	if (attempt.operation === 'discharge') return 'discharge';
	if (attempt.operation === 'release') return 'release_bed';
	return attempt.payload.expected_assignment_uid ? 'transfer_bed' : 'assign_bed';
}
export async function mutateAdmission(
	scope: AdmissionScope,
	attempt: AdmissionAttempt,
	session: string,
	retrying = false
): Promise<AdmissionItem> {
	const context = { tenantUid: scope.tenantUid, branchUid: scope.branchUid };
	const allowed = () =>
		session === admissionSession(stores) &&
		(attempt.operation === 'admit'
			? canAccessAdmissions(stores, context, 'admit')
			: canActOnAdmission(stores, context, attempt.item, attemptAction(attempt)));
	if (!allowed()) throw new Error('Your admission access or session changed.');
	let item: AdmissionItem, verified: boolean;
	const post = async (payload: object, uid = '') =>
		AdmissionItemSchema.parse(
			(
				await server.post<CarivaServerResp<unknown>>(
					admissions.mutation(context, attempt.operation, uid),
					payload,
					...('key' in attempt
						? [{ headers: { 'Idempotency-Key': z.uuid().parse(attempt.key) } }]
						: [])
				)
			).data.data
		);
	if (attempt.operation === 'admit') {
		const payload = CreateAdmissionSchema.parse(attempt.payload);
		item = await post(payload);
		verified =
			item.patient_uid === payload.patient_uid &&
			item.source === payload.source &&
			item.attending_uid === payload.attending_uid &&
			(item.source_encounter_uid ?? null) === payload.source_encounter_uid &&
			(!item.current_bed || item.current_bed.bed_uid === payload.bed_uid);
	} else if (attempt.operation === 'bed') {
		const payload = AssignBedSchema.parse(attempt.payload);
		item = await post(payload, attempt.item.uid);
		verified = item.uid === attempt.item.uid && item.current_bed?.bed_uid === payload.bed_uid;
	} else if (attempt.operation === 'release') {
		item = await post(ReleaseBedSchema.parse(attempt.payload), attempt.item.uid);
		verified = item.uid === attempt.item.uid && !item.current_bed;
	} else {
		const uid = attempt.item.uid;
		const payload = DischargeAdmissionSchema.parse(attempt.payload);
		const ended = retrying
			? AdmissionItemSchema.parse(
					(
						await server.get<CarivaServerResp<unknown>>(
							admissions.read(context, 'detail', {}, uid).path
						)
					).data.data
				)
			: null;
		if (ended && ended.status !== 'admitted') {
			item = ended;
			if (
				item.discharged_by_uid !== noteActor(stores) ||
				item.discharge_disposition !== payload.discharge_disposition
			)
				throw new AdmissionChangedError('This hospital stay has already ended.');
		} else {
			item = await post(payload, uid);
		}
		verified =
			item.uid === uid &&
			item.status === 'discharged' &&
			item.discharge_disposition === payload.discharge_disposition;
	}
	if (!allowed() || !verified || !matchesAdmission(item, context))
		throw new Error('The saved record could not be checked. Try the same request again.');
	return item;
}
