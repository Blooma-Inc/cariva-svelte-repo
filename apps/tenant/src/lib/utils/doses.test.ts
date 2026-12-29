import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import {
	doseAmount,
	doseDraftSchema,
	doseError,
	doseErrorKind,
	doseMoment,
	dosePayload,
	groupDoseRecords,
	needsDoseReason,
	outcomeLabel,
	visitDose
} from './doses';
import { order } from '$lib/components/doses/tests/fixtures';

const zone = 'Africa/Lagos';
const ordered = { dose_value: '2', dose_unit: 'tablet', route: 'oral' };
const rules = (over: Partial<DoseRules> = {}): DoseRules => ({
	ordered,
	scheduledFor: '2026-12-28T13:00:00Z',
	mustCheckAllergies: false,
	...over
});
const draft = (over: Partial<DoseDraft> = {}): DoseDraft => ({
	outcome: 'given',
	dose_value: '2',
	earlier: false,
	occurred_at: '',
	reason_code: '',
	note: '',
	allergies_checked: false,
	wrong: '',
	replace: false,
	...over
});
const problems = (value: DoseDraft, limits = rules()) => {
	const result = doseDraftSchema(() => limits).safeParse(value);
	return result.success ? [] : result.error.issues.map((issue) => issue.path[0]);
};
const refusal = (status: number, code = '') =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, message: 'Server text', status } }
	});
const record = (uid: string, over: Partial<DoseRecord> = {}) =>
	({
		uid,
		prescription_uid: 'order-a',
		scheduled_for: null,
		occurred_at: '2026-12-28T13:00:00Z',
		...over
	}) as DoseRecord;

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-28T13:02:00Z');
});
afterEach(() => vi.useRealTimers());

it('takes a full dose now without a reason', () => {
	expect(problems(draft())).toEqual([]);
	expect(dosePayload(draft(), rules(), 3, 5)).toEqual({
		expected_prescription_revision: 3,
		scheduled_for: '2026-12-28T13:00:00Z',
		outcome: 'given',
		occurred_at: '2026-12-28T13:02:00.000Z',
		dose_value: '2',
		dose_unit: 'tablet',
		route: 'oral',
		reason_code: null,
		note: null,
		allergies_acknowledged: false,
		allergy_list_revision: 5
	});
});
it('never sends a dose for a dose that was not given', () => {
	const value = draft({ outcome: 'withheld', reason_code: 'nil_by_mouth', note: ' Scan ' });
	expect(dosePayload(value, rules(), 1, 0)).toMatchObject({
		dose_value: null,
		dose_unit: null,
		route: null,
		reason_code: 'nil_by_mouth',
		note: 'Scan'
	});
});
it('refuses a bigger dose, and asks why a dose is smaller', () => {
	expect(problems(draft({ dose_value: '3' }))).toEqual(['dose_value']);
	expect(problems(draft({ dose_value: '0' }))).toContain('dose_value');
	expect(problems(draft({ dose_value: '1' }))).toEqual(['reason_code']);
	expect(problems(draft({ dose_value: '1', reason_code: 'other' }))).toEqual(['note']);
	expect(problems(draft({ dose_value: '1', reason_code: 'partial_dose' }))).toEqual([]);
});
it('asks why a dose is more than 60 minutes early', () => {
	const at = (scheduledFor: string) => needsDoseReason(draft(), rules({ scheduledFor }));
	expect(at('2026-12-28T14:02:00Z')).toBe(false);
	expect(at('2026-12-28T14:03:00Z')).toBe(true);
	expect(
		needsDoseReason(
			draft({ earlier: true, occurred_at: '2026-12-28T11:00:00Z' }),
			rules({ scheduledFor: '2026-12-28T13:00:00Z' })
		)
	).toBe(true);
});
it('needs a note when a dose is both smaller and early', () => {
	const limits = rules({ scheduledFor: '2026-12-28T15:00:00Z' });
	const early = draft({ reason_code: 'given_early' });
	expect(problems(early, limits)).toEqual([]);
	expect(problems({ ...early, dose_value: '1' }, limits)).toEqual(['note']);
	expect(problems({ ...early, dose_value: '1', note: 'Leaving for a scan.' }, limits)).toEqual([]);
});
it.each(['withheld', 'refused', 'missed'])('needs a reason for %s', (outcome) => {
	expect(problems(draft({ outcome }))).toEqual(['reason_code']);
});
it('refuses a missing or future time', () => {
	expect(problems(draft({ earlier: true }))).toContain('occurred_at');
	expect(problems(draft({ earlier: true, occurred_at: '2026-12-28T13:03:00Z' }))).toEqual([
		'occurred_at'
	]);
});
it('needs the allergy check when the list changed', () => {
	const limits = rules({ mustCheckAllergies: true });
	expect(problems(draft(), limits)).toEqual(['allergies_checked']);
	expect(problems(draft({ allergies_checked: true }), limits)).toEqual([]);
});
it('needs a reason for a correction and a replacement that differs', () => {
	const original = {
		outcome: 'given',
		occurred_at: '2026-12-28T13:01:20Z',
		dose_value: '2.0',
		reason_code: null,
		note: null
	} as DoseRecord;
	const limits = rules({ original });
	const same = draft({ earlier: true, occurred_at: '2026-12-28T13:01:00Z', replace: true });
	expect(problems(draft(), limits)).toEqual(['wrong']);
	expect(problems(draft({ wrong: 'Wrong patient' }), limits)).toEqual([]);
	expect(problems({ ...same, wrong: 'Wrong dose' }, limits)).toEqual(['outcome']);
	expect(
		problems({ ...same, wrong: 'Wrong dose', dose_value: '1', reason_code: 'partial_dose' }, limits)
	).toEqual([]);
});
it('turns a visit order into a dose with the order’s own time and allergy list', () => {
	const item = order({ schedule: { kind: 'once', starts_at: '2026-12-28T13:00:00Z' } });
	const patient = { name: 'Musa Garba', number: 'CAR/SRH/0512' };
	expect(visitDose(item as PrescriptionItem, patient)).toMatchObject({
		prescription_revision: 3,
		encounter_uid: item.source_encounter_uid,
		scheduled_for: '2026-12-28T13:00:00Z',
		ordered_dose: { dose_value: '2', dose_unit: 'tablet', route: 'oral' },
		allergy_summary: { list_revision: 1 }
	});
	const needed = {
		kind: 'as_needed',
		starts_at: '2026-12-28T13:00:00Z',
		reason: 'Pain',
		min_interval_hours: 4,
		max_doses_24h: 4
	};
	expect(visitDose({ ...item, schedule: needed } as PrescriptionItem, patient).scheduled_for).toBe(
		null
	);
});
it('groups records by order and by day in the branch timezone, newest first', () => {
	const groups = groupDoseRecords(
		[
			record('a', { scheduled_for: '2026-12-28T05:00:00Z' }),
			record('b', { scheduled_for: '2026-12-27T23:30:00Z' }),
			record('c', { scheduled_for: '2026-12-27T22:30:00Z' }),
			record('d', { prescription_uid: 'order-b' })
		],
		zone
	);
	expect(groups.map(({ uid }) => uid)).toEqual(['order-a', 'order-b']);
	expect(groups[0].days.map(({ day, records }) => [day, records.map(({ uid }) => uid)])).toEqual([
		['2026-12-28', ['a', 'b']],
		['2026-12-27', ['c']]
	]);
});
it('shows times, amounts and new outcomes plainly', () => {
	expect(doseMoment('2026-12-28T05:05:00Z', zone)).toBe('06:05');
	expect(doseMoment('2026-12-27T05:05:00Z', zone)).toContain('27 Dec 2026');
	expect(doseAmount({ outcome: 'given', dose_value: '1', dose_unit: 'tablet' })).toBe('1 tablet');
	expect(doseAmount({ outcome: 'refused', dose_value: null, dose_unit: null })).toBe('No dose');
	expect(outcomeLabel('partly_given')).toBe('Partly given');
});
it('sorts failures into uncertain, editable and stale', () => {
	expect(doseErrorKind(new AxiosError('Network Error'))).toBe('uncertain');
	expect([500, 408, 429].map((status) => doseErrorKind(refusal(status)))).toEqual(
		Array(3).fill('uncertain')
	);
	expect(doseErrorKind(refusal(409, 'ADMINISTRATION_ALLERGIES_CHANGED'))).toBe('editable');
	expect(doseErrorKind(refusal(422))).toBe('editable');
	expect(doseErrorKind(refusal(409, 'PRESCRIPTION_REVISION_CONFLICT'))).toBe('stale');
	expect(doseErrorKind(refusal(409, 'NEW_CODE'))).toBe('stale');
	expect(doseError(refusal(409, 'ADMINISTRATION_TOO_SOON'))).toContain('too soon');
});
