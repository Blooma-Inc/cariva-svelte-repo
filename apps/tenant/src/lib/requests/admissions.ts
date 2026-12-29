import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { admissions } from '$lib/hooks/admissions/fetch-key-factory';
import {
	admissionSession,
	canAccessAdmissions,
	canActOnAdmission,
	canChangeAttending,
	matchesAdmission
} from '$lib/utils/admissions';
import {
	AdmissionItemSchema,
	AssignBedSchema,
	ChangeAttendingSchema,
	CreateAdmissionSchema,
	DischargeAdmissionSchema,
	ReleaseBedSchema
} from '$lib/validators/admissions';
import server from './index';

function attemptAction(attempt: Exclude<AdmissionAttempt, { operation: 'admit' | 'attending' }>) {
	if (attempt.operation === 'discharge') return 'discharge';
	if (attempt.operation === 'release') return 'release_bed';
	return attempt.payload.expected_assignment_uid ? 'transfer_bed' : 'assign_bed';
}
export async function mutateAdmission(
	scope: AdmissionScope,
	attempt: AdmissionAttempt,
	session: string
): Promise<AdmissionItem> {
	const context = { tenantUid: scope.tenantUid, branchUid: scope.branchUid };
	const allowed = () =>
		session === admissionSession(stores) &&
		(attempt.operation === 'admit'
			? canAccessAdmissions(stores, context, 'admit')
			: attempt.operation === 'attending'
				? canChangeAttending(stores, context, attempt.item)
				: canActOnAdmission(stores, context, attempt.item, attemptAction(attempt)));
	if (!allowed()) throw new Error('Your admission access or session changed.');
	let item: AdmissionItem, verified: boolean;
	const post = async (payload: object, uid = '') =>
		AdmissionItemSchema.parse(
			(
				await server.post<CarivaServerResp<unknown>>(
					admissions.mutation(context, attempt.operation, uid),
					payload,
					{ headers: { 'Idempotency-Key': z.uuid().parse(attempt.key) } }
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
	} else if (attempt.operation === 'attending') {
		const payload = ChangeAttendingSchema.parse(attempt.payload);
		item = await post(payload, attempt.item.uid);
		verified = item.uid === attempt.item.uid && item.attending_uid === payload.attending_uid;
	} else if (attempt.operation === 'bed') {
		const payload = AssignBedSchema.parse(attempt.payload);
		item = await post(payload, attempt.item.uid);
		verified = item.uid === attempt.item.uid && item.current_bed?.bed_uid === payload.bed_uid;
	} else if (attempt.operation === 'release') {
		item = await post(ReleaseBedSchema.parse(attempt.payload), attempt.item.uid);
		verified = item.uid === attempt.item.uid && !item.current_bed;
	} else {
		const payload = DischargeAdmissionSchema.parse(attempt.payload);
		item = await post(payload, attempt.item.uid);
		verified =
			item.uid === attempt.item.uid &&
			item.status === 'discharged' &&
			item.discharge_disposition === payload.discharge_disposition;
	}
	if (!allowed() || !verified || !matchesAdmission(item, context))
		throw new Error('The saved record could not be checked. Try the same request again.');
	return item;
}
