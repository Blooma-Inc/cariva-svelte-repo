import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	buildSchedule,
	describePrescription,
	describeStoredSchedule,
	emptyPrescriptionDraft,
	prescriptionDraftSchema,
	prescriptionLine,
	sameSchedule
} from './prescription-schedule';
const lagos = 'Africa/Lagos';
const product = {
	uid: '8186b124-f8f4-41df-90c8-f8260d039fc7',
	version: '2026-12',
	catalogue_revision: 3
} as PrescriptionCatalogueItem;
const draft = (changes: Partial<PrescriptionDraft> = {}): PrescriptionDraft => ({
	...emptyPrescriptionDraft,
	medication_uid: product.uid,
	dose_value: '1',
	dose_unit: 'tablet',
	route: 'oral',
	how_often: 'shortcut:TDS',
	times: ['08:00', '14:00', '20:00'],
	duration_value: '5',
	duration_unit: 'd',
	patient_instructions: 'Take with water.',
	allergy_acknowledged: true,
	...changes
});
const words = (changes: Partial<PrescriptionDraft>, timezone = lagos) =>
	describePrescription(
		prescriptionLine(draft(changes), product, timezone) as PrescriptionLine,
		timezone
	);
const problems = (changes: Partial<PrescriptionDraft>, inpatient = false, timezone = lagos) => {
	const parsed = prescriptionDraftSchema(timezone, inpatient).safeParse(draft(changes));
	return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'));
};
beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-26T10:30:25Z');
});
afterEach(() => vi.useRealTimers());
describe('building a schedule', () => {
	it('starts now, to the minute, with sorted branch times', () => {
		expect(buildSchedule(draft({ times: ['20:00', '08:00'] }), lagos)).toEqual({
			kind: 'times',
			starts_at: '2026-12-26T10:30:00.000Z',
			times: ['08:00', '20:00'],
			every_days: 1
		});
	});
	it('counts repeats from the day of the first dose', () => {
		const depot = { how_often: 'times', times: ['10:00'], every_days: '28' };
		expect(buildSchedule(draft(depot), lagos)).toMatchObject({
			starts_at: '2026-12-26T23:00:00.000Z',
			every_days: 28
		});
		expect(buildSchedule(draft({ ...depot, times: ['16:00'] }), lagos).starts_at).toBe(
			'2026-12-26T10:30:00.000Z'
		);
	});
	it('reads a set time in the branch timezone', () => {
		const set = { how_often: 'interval', interval_hours: '8', start: 'start_set' };
		const starts_at = '2026-12-26T20:00';
		expect(buildSchedule(draft({ ...set, starts_at }), lagos)).toEqual({
			kind: 'interval',
			starts_at: '2026-12-26T19:00:00.000Z',
			interval_hours: 8
		});
		expect(buildSchedule(draft({ ...set, starts_at }), 'Asia/Tokyo').starts_at).toBe(
			'2026-12-26T11:00:00.000Z'
		);
	});
	it('sends no duration for one dose or until stopped', () => {
		for (const changes of [{ how_often: 'once' }, { until_stopped: true }])
			expect(prescriptionLine(draft(changes), product, lagos)).toMatchObject({
				duration_value: null,
				duration_unit: null
			});
	});
});
describe('plain words', () => {
	it('says dose, route, times, length and first dose', () => {
		expect(words({})).toBe(
			'1 tablet by mouth, 3 times a day at 08:00, 14:00 and 20:00, for 5 days. First dose today, 14:00.'
		);
	});
	it('moves to the next day after the last dose time', () => {
		vi.setSystemTime('2026-12-26T21:30:00Z');
		expect(words({ duration_value: '1', duration_unit: 'wk' })).toContain(
			'for 1 week. First dose tomorrow, 08:00.'
		);
	});
	it.each([
		[
			{ how_often: 'interval', interval_hours: '8', dose_value: '2', until_stopped: true },
			'2 tablets by mouth, every 8 hours, until stopped. First dose today, 11:30.'
		],
		[
			{ how_often: 'once', dose_value: '120', dose_unit: 'mg', route: 'intravenous' },
			'120 mg into a vein, one dose only. Due today, 11:30.'
		],
		[
			{
				how_often: 'as_needed',
				reason: 'Pain',
				min_interval_hours: '6',
				max_doses_24h: '4'
			},
			'1 tablet by mouth, when needed for pain, at least 6 hours apart, no more than 4 doses in 24 hours, for 5 days. Can be given from today, 11:30.'
		],
		[
			{ how_often: 'times', times: ['10:00'], every_days: '28', until_stopped: true },
			'1 tablet by mouth, every 28 days at 10:00, until stopped. First dose tomorrow, 10:00.'
		]
	])('describes %o', (changes, expected) => {
		expect(words(changes)).toBe(expected);
	});
	it('describes a saved order in its own timezone and stays quiet without a schedule', () => {
		const item = {
			schedule: {
				kind: 'times',
				times: ['08:00', '20:00'],
				every_days: 1,
				starts_at: '2026-12-25T13:00:00Z'
			},
			schedule_timezone: lagos
		} as unknown as PrescriptionItem;
		expect(describeStoredSchedule(item, 'UTC')).toBe(
			'Twice a day at 08:00 and 20:00. First dose 25 Dec 2026, 20:00.'
		);
		expect(describeStoredSchedule({ ...item, schedule: null }, 'UTC')).toBe('');
		expect(describeStoredSchedule({ ...item, schedule: { kind: 'taper' } }, 'UTC')).toBe('');
	});
});
describe('checking the form', () => {
	it('accepts complete orders', () => {
		expect(problems({})).toEqual([]);
		expect(problems({ how_often: 'once', duration_value: '', duration_unit: '' })).toEqual([]);
	});
	it('allows until stopped only for a hospital stay', () => {
		const open = { until_stopped: true, duration_value: '', duration_unit: '' };
		expect(problems(open, true)).toEqual([]);
		expect(problems(open)).toEqual(['duration_value', 'duration_unit']);
	});
	it('points at missing, repeated and out-of-range values', () => {
		expect(problems({ times: ['08:00', '', '08:00'] })).toEqual(['times.1', 'times.2']);
		expect(problems({ how_often: 'times', times: [], every_days: '91' })).toEqual([
			'how_often',
			'every_days'
		]);
		expect(problems({ how_often: 'interval', interval_hours: '73' })).toEqual(['interval_hours']);
		expect(problems({ how_often: 'as_needed', max_doses_24h: '25' })).toEqual([
			'reason',
			'min_interval_hours',
			'max_doses_24h'
		]);
	});
	it('limits a set time to 24 hours back and 90 days ahead', () => {
		const at = (starts_at: string) => problems({ start: 'start_set', starts_at });
		expect(at('')).toEqual(['starts_at']);
		expect(at('2026-12-25T11:00')).toEqual(['starts_at']);
		expect(at('2026-12-25T12:00')).toEqual([]);
		expect(at('2027-03-26T11:00')).toEqual([]);
		expect(at('2027-03-27T11:00')).toEqual(['starts_at']);
	});
	it('refuses a time that the branch clock skips', () => {
		vi.setSystemTime('2026-03-28T10:00:00Z');
		expect(
			problems({ start: 'start_set', starts_at: '2026-03-29T01:30' }, false, 'Europe/London')
		).toEqual(['starts_at']);
	});
});
it('compares schedules by meaning, not by text', () => {
	const sent = buildSchedule(draft(), lagos);
	expect(sameSchedule({ ...sent, starts_at: '2026-12-26T11:30:00+01:00' }, sent)).toBe(true);
	expect(sameSchedule({ ...sent, every_days: 2 }, sent)).toBe(false);
	expect(sameSchedule({ kind: 'once', starts_at: sent.starts_at }, sent)).toBe(false);
	expect(sameSchedule(null, sent)).toBe(false);
});
