import { isAxiosError } from 'axios';
import { parseAbsolute, toCalendarDate, today } from '@internationalized/date';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS, roundPermissions } from '$lib/configs/permissions';
import { DoseDraftSchema, RecordDoseSchema } from '$lib/validators/doses';
import { doseValueSchema, PrescriptionScheduleSchema } from '$lib/validators/prescriptions';
import { canReadEncounters, encounterBranch, encounterDate } from './encounter-workspace';
import { parseError } from './errorHandler';
import { doseUnit } from './prescription-schedule';
import { snakeCaseToSentenceCase } from './strings';

type Context = Pick<RootStore, 'AppStore' | 'AuthStore' | 'PermissionStore'>;
const sessionGrants = [
	PERMISSIONS.PATIENTS_READ,
	PERMISSIONS.ENCOUNTERS_READ,
	PERMISSIONS.PRESCRIPTIONS_READ,
	PERMISSIONS.ALLERGIES_READ,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_RECORD,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_CORRECT
];
const recordGrants = [
	PERMISSIONS.PRESCRIPTIONS_READ,
	PERMISSIONS.ALLERGIES_READ,
	PERMISSIONS.MEDICATION_ADMINISTRATIONS_RECORD
];

export function doseSession(root: Context) {
	return root.AuthStore.sessionKey
		? JSON.stringify([
				root.AuthStore.sessionKey,
				...sessionGrants.map((permission) => root.PermissionStore.can(permission))
			])
		: '';
}
function inScope(root: Context, scope: DoseScope) {
	return (
		!!doseSession(root) &&
		!!scope.tenantUid &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		canReadEncounters(root, scope.branchUid)
	);
}
export function canReadDoseRecords(root: Context, scope: DoseScope) {
	return (
		inScope(root, scope) && root.PermissionStore.can(PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ)
	);
}
export function canReadRound(root: Context, scope: DoseScope) {
	return (
		!!doseSession(root) &&
		!!scope.tenantUid &&
		scope.tenantUid === root.AppStore.currentTenant.uid &&
		encounterBranch(root)?.branch_uid === scope.branchUid &&
		root.PermissionStore.canAll(roundPermissions)
	);
}
export function canRecordDoses(root: Context, scope: DoseScope) {
	return inScope(root, scope) && root.PermissionStore.canAll(recordGrants);
}
export function canCorrectDose(root: Context, scope: DoseScope, item: DoseRecord) {
	return (
		inScope(root, scope) &&
		root.PermissionStore.can(PERMISSIONS.MEDICATION_ADMINISTRATIONS_CORRECT) &&
		item.status === 'recorded' &&
		(item.allowed_actions ?? []).includes('correct')
	);
}

export function canRecordInVisit(root: Context, scope: DoseScope, order: PrescriptionItem) {
	return canRecordDoses(root, scope) && order.allowed_actions.includes('record_administration');
}
export function visitDose(
	order: PrescriptionItem,
	patient: { name: string; number: string }
): VisitDose {
	const schedule = PrescriptionScheduleSchema.safeParse(order.schedule).data;
	return {
		prescription_uid: order.uid,
		prescription_revision: order.revision,
		prescription_status: order.status,
		encounter_uid: order.source_encounter_uid,
		patient: { uid: order.patient_uid, display_name: patient.name, patient_no: patient.number },
		medication: order.medication,
		ordered_dose: {
			dose_value: order.dose_value,
			dose_unit: order.dose_unit,
			route: order.route,
			dosage_text: order.dosage_text
		},
		order_notes: order.notes,
		scheduled_for: schedule?.kind === 'once' ? schedule.starts_at : null,
		state: null,
		record: null,
		last_given_at: null,
		allergy_summary: { list_revision: order.allergy_list_revision },
		allergies_changed_since_order: false
	};
}

export const doseOutcomes: Record<DoseOutcome, string> = {
	given: 'Given',
	withheld: 'Withheld',
	refused: 'Refused',
	missed: 'Missed'
};
export function outcomeLabel(outcome: string) {
	return doseOutcomes[outcome as DoseOutcome] ?? snakeCaseToSentenceCase(outcome);
}
export function doseAmount(item: Pick<DoseRecord, 'outcome' | 'dose_value' | 'dose_unit'>) {
	return item.dose_value && item.dose_unit
		? `${item.dose_value} ${doseUnit(item.dose_value, item.dose_unit)}`
		: 'No dose';
}

export function clockTime(value: string, timezone: string) {
	return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, timeStyle: 'short' }).format(
		new Date(value)
	);
}
export function doseDay(value: string, timezone: string) {
	return toCalendarDate(parseAbsolute(value, timezone)).toString();
}
export function dayLabel(day: string, timezone: string) {
	const label = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(
		new Date(`${day}T00:00:00Z`)
	);
	return day === today(timezone).toString() ? `Today, ${label}` : label;
}
export function doseMoment(value: string, timezone: string, day = today(timezone).toString()) {
	return doseDay(value, timezone) === day
		? clockTime(value, timezone)
		: encounterDate(value, timezone);
}

export const doseSlot = (item: Pick<DoseRecord, 'scheduled_for' | 'occurred_at'>) =>
	item.scheduled_for ?? item.occurred_at;
export function groupDoseRecords(items: DoseRecord[], timezone: string) {
	const orders = new Map<string, { latest: DoseRecord; days: Map<string, DoseRecord[]> }>();
	for (const item of items) {
		const order = orders.get(item.prescription_uid) ?? { latest: item, days: new Map() };
		const day = doseDay(doseSlot(item), timezone);
		order.days.set(day, [...(order.days.get(day) ?? []), item]);
		orders.set(item.prescription_uid, order);
	}
	return [...orders].map(([uid, { latest, days }]) => ({
		uid,
		latest,
		days: [...days]
			.sort(([a], [b]) => b.localeCompare(a))
			.map(([day, records]) => ({
				day,
				records: records.sort((a, b) => Date.parse(doseSlot(b)) - Date.parse(doseSlot(a)))
			}))
	}));
}

export const beforeAdmission = (item: DoseRecord, encounter: string) =>
	!item.admission_uid && item.encounter_uid !== encounter;

const earlyLimit = 60 * 60_000;
function doseDifference(draft: DoseDraft, rules: DoseRules, now: number) {
	const at = draft.earlier ? Date.parse(draft.occurred_at) : now;
	return {
		smaller: Number(draft.dose_value) < Number(rules.ordered.dose_value),
		early: !!rules.scheduledFor && Date.parse(rules.scheduledFor) - at > earlyLimit
	};
}
export function needsDoseReason(draft: DoseDraft, rules: DoseRules, now = Date.now()) {
	if (draft.outcome !== 'given') return true;
	const { smaller, early } = doseDifference(draft, rules, now);
	return smaller || early;
}
export function doseNoteReason(draft: DoseDraft, rules: DoseRules, now = Date.now()) {
	if (draft.reason_code === 'other') return 'Other';
	if (draft.outcome !== 'given') return '';
	const { smaller, early } = doseDifference(draft, rules, now);
	return smaller && early ? 'a dose that is both smaller and early' : '';
}
function sameEntry(draft: DoseDraft, original: DoseRecord) {
	return (
		draft.outcome === original.outcome &&
		Date.parse(draft.occurred_at) ===
			Math.floor(Date.parse(original.occurred_at) / 60_000) * 60_000 &&
		(draft.outcome !== 'given' || Number(draft.dose_value) === Number(original.dose_value)) &&
		draft.reason_code === (original.reason_code ?? '') &&
		draft.note.trim() === (original.note ?? '')
	);
}
export function doseDraftSchema(rules: () => DoseRules) {
	return DoseDraftSchema.superRefine((draft, ctx) => {
		const current = rules();
		const problem = (path: keyof DoseDraft, message: string) =>
			ctx.addIssue({ code: 'custom', path: [path], message });
		if (current.original) {
			if (!draft.wrong) problem('wrong', 'Say what was wrong.');
			if (!draft.replace) return;
			if (sameEntry(draft, current.original))
				problem('outcome', 'This is the same as the entry you are correcting.');
		}
		if (draft.earlier) {
			if (!draft.occurred_at) problem('occurred_at', 'Enter the date and time.');
			else if (Date.parse(draft.occurred_at) > Date.now())
				problem('occurred_at', 'Choose a time that has passed.');
		}
		if (draft.outcome === 'given') {
			const { dose_value, dose_unit } = current.ordered;
			const dose = doseValueSchema.safeParse(draft.dose_value);
			if (!dose.success) problem('dose_value', dose.error.issues[0].message);
			else if (Number(draft.dose_value) > Number(dose_value))
				problem(
					'dose_value',
					`The order is for ${dose_value} ${doseUnit(dose_value, dose_unit)}. A bigger dose needs a new order.`
				);
		}
		if (needsDoseReason(draft, current)) {
			if (!draft.reason_code) problem('reason_code', 'Choose a reason.');
			const noteReason = doseNoteReason(draft, current);
			if (draft.reason_code && noteReason && !draft.note)
				problem('note', `Write a note for ${noteReason}.`);
		}
		if (current.mustCheckAllergies && !draft.allergies_checked)
			problem('allergies_checked', 'Check the allergies first.');
	});
}
export function dosePayload(
	draft: DoseDraft,
	rules: DoseRules,
	revision: number,
	allergyRevision: number | null
): RecordDosePayload {
	const given = draft.outcome === 'given';
	const reason = needsDoseReason(draft, rules);
	return RecordDoseSchema.parse({
		expected_prescription_revision: revision,
		scheduled_for: rules.scheduledFor,
		outcome: draft.outcome,
		occurred_at: draft.earlier ? draft.occurred_at : new Date().toISOString(),
		dose_value: given ? draft.dose_value : null,
		dose_unit: given ? rules.ordered.dose_unit : null,
		route: given ? rules.ordered.route : null,
		reason_code: reason ? draft.reason_code : null,
		note: (reason && draft.note.trim()) || null,
		allergies_acknowledged: draft.allergies_checked,
		allergy_list_revision: allergyRevision
	});
}

const orderChanged = 'Nothing was saved. The order changed.';
const refusals: Record<string, string> = {
	ADMINISTRATION_ALREADY_RECORDED: 'Your entry was not saved. This dose already has a record.',
	ADMINISTRATION_NOT_DUE: 'Nothing was saved. This is no longer a dose time for this order.',
	ADMINISTRATION_TOO_SOON: 'Nothing was saved. It is too soon after the last dose.',
	ADMINISTRATION_LIMIT_REACHED:
		'Nothing was saved. The most doses allowed in 24 hours have been given.',
	ADMINISTRATION_DOSE_EXCEEDS_ORDER:
		'Nothing was saved. The dose is bigger than the order. A bigger dose needs a new order.',
	ADMINISTRATION_ALLERGIES_CHANGED:
		'Nothing was saved. The allergies changed. Check them below, then save again.',
	ADMINISTRATION_REVISION_CONFLICT: 'Nothing was saved. Someone else changed this entry.',
	ADMINISTRATION_TERMINAL: 'Nothing was saved. This entry is already marked in error.',
	PRESCRIPTION_REVISION_CONFLICT: orderChanged,
	PRESCRIPTION_TERMINAL: 'Nothing was saved. This order has ended.',
	PRESCRIPTION_NOT_ON_SITE:
		'Nothing was saved. This order is not marked to give during the visit. Ask the doctor for a new order.',
	ENCOUNTER_NOT_IN_PROGRESS:
		'Nothing was saved. This visit has ended. You can only enter a dose from before it ended, for 24 hours after.',
	ADMISSION_NOT_ACTIVE: 'Nothing was saved. This hospital stay has ended.',
	IDEMPOTENCY_KEY_REUSED: 'This request was already used with other details.'
};
const editable = new Set([
	'ADMINISTRATION_ALREADY_RECORDED',
	'ADMINISTRATION_TOO_SOON',
	'ADMINISTRATION_LIMIT_REACHED',
	'ADMINISTRATION_DOSE_EXCEEDS_ORDER',
	'ADMINISTRATION_ALLERGIES_CHANGED',
	'ENCOUNTER_NOT_IN_PROGRESS'
]);
export function doseErrorCode(error: unknown): string {
	return (isAxiosError(error) && error.response?.data?.code) || '';
}
export function doseNextAllowed(error: unknown): string {
	return (isAxiosError(error) && error.response?.data?.details?.next_allowed_at) || '';
}
export function doseError(error: unknown) {
	return refusals[doseErrorCode(error)] ?? parseError(error);
}
export function doseErrorKind(error: unknown): 'uncertain' | 'editable' | 'stale' {
	if (editable.has(doseErrorCode(error))) return 'editable';
	const status = isAxiosError(error) ? error.response?.status : undefined;
	if (!status || status < 400 || status >= 500 || [408, 429].includes(status)) return 'uncertain';
	return [403, 404, 409].includes(status) ? 'stale' : 'editable';
}
