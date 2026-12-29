import {
	now,
	parseAbsolute,
	parseDateTime,
	parseTime,
	toCalendarDate,
	toCalendarDateTime,
	toZoned,
	today,
	type ZonedDateTime
} from '@internationalized/date';
import {
	DoseTimeSchema,
	PrescriptionDraftSchema,
	PrescriptionScheduleSchema
} from '$lib/validators/prescriptions';
const shortcutPrefix = 'shortcut:';
export const scheduleKinds = [
	{ value: 'interval', label: 'Every few hours' },
	{ value: 'once', label: 'Once' },
	{ value: 'as_needed', label: 'When needed' },
	{ value: 'times', label: 'Other times' }
];
export function shortcutValue(shortcut: ScheduleShortcut) {
	return `${shortcutPrefix}${shortcut.code}`;
}
export function usesDoseTimes(howOften: string) {
	return howOften === 'times' || howOften.startsWith(shortcutPrefix);
}
export function canGiveInVisit(howOften: string, inpatient: boolean) {
	return !inpatient && ['once', 'as_needed'].includes(howOften);
}
export const emptyPrescriptionDraft: PrescriptionDraft = {
	medication_uid: '',
	matched_alias: '',
	give_on_site: false,
	dose_value: '',
	dose_unit: '',
	route: '',
	how_often: '',
	times: [],
	every_days: '1',
	interval_hours: '',
	reason: '',
	min_interval_hours: '',
	max_doses_24h: '',
	start: 'start_now',
	starts_at: '',
	until_stopped: false,
	duration_value: '',
	duration_unit: '',
	patient_instructions: '',
	notes: ''
};
function minuteStart(value: ZonedDateTime) {
	return value.set({ second: 0, millisecond: 0 });
}
function draftStart(draft: PrescriptionDraft, timezone: string) {
	return draft.start === 'start_set'
		? toZoned(parseDateTime(draft.starts_at), timezone, 'reject')
		: minuteStart(now(timezone));
}
export function startProblem(draft: PrescriptionDraft, timezone: string) {
	if (draft.start !== 'start_set') return '';
	if (!draft.starts_at) return 'Enter the date and time.';
	try {
		const start = draftStart(draft, timezone).toDate().getTime();
		if (start < now(timezone).subtract({ hours: 24 }).toDate().getTime())
			return 'Choose a time within the last 24 hours.';
		return start > now(timezone).add({ days: 90 }).toDate().getTime()
			? 'Choose a time within the next 90 days.'
			: '';
	} catch {
		return 'This time does not exist at this branch. Choose another.';
	}
}
export function prescriptionDraftSchema(timezone: string, inpatient: boolean) {
	return PrescriptionDraftSchema.superRefine((draft, ctx) => {
		const problem = (path: (string | number)[], message: string) =>
			ctx.addIssue({ code: 'custom', path, message });
		const whole = (field: keyof PrescriptionDraft, max: number, message: string) => {
			const value = String(draft[field]).trim();
			if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max)
				problem([field], message);
		};
		if (usesDoseTimes(draft.how_often)) {
			if (!draft.times.length) problem(['how_often'], 'Add at least one dose time.');
			draft.times.forEach((time, index) => {
				if (!DoseTimeSchema.safeParse(time).success) problem(['times', index], 'Enter a time.');
				else if (draft.times.indexOf(time) !== index)
					problem(['times', index], 'This time is already in the list.');
			});
			whole('every_days', 90, 'Enter a number of days from 1 to 90.');
		}
		if (draft.how_often === 'interval')
			whole('interval_hours', 72, 'Enter a number of hours from 1 to 72.');
		if (draft.how_often === 'as_needed') {
			if (!draft.reason.trim()) problem(['reason'], 'Enter the reason it may be needed.');
			whole('min_interval_hours', 72, 'Enter a number of hours from 1 to 72.');
			whole('max_doses_24h', 24, 'Enter a number of doses from 1 to 24.');
		}
		const start = startProblem(draft, timezone);
		if (start) problem(['starts_at'], start);
		if (draft.how_often === 'once' || (inpatient && draft.until_stopped)) return;
		whole('duration_value', 3650, 'Enter a whole number from 1 to 3,650.');
		if (!['d', 'wk'].includes(draft.duration_unit))
			problem(['duration_unit'], 'Select days or weeks.');
	});
}
function firstDoseTime(start: ZonedDateTime, times: string[]) {
	for (const days of [0, 1])
		for (const time of times) {
			const slot = toZoned(
				toCalendarDateTime(toCalendarDate(start).add({ days }), parseTime(time)),
				start.timeZone
			);
			if (slot.compare(start) >= 0) return slot;
		}
	return start;
}
export function buildSchedule(draft: PrescriptionDraft, timezone: string): PrescriptionSchedule {
	const start = draftStart(draft, timezone);
	const starts_at = start.toDate().toISOString();
	if (draft.how_often === 'interval')
		return { kind: 'interval', starts_at, interval_hours: Number(draft.interval_hours) };
	if (draft.how_often === 'once') return { kind: 'once', starts_at };
	if (draft.how_often === 'as_needed')
		return {
			kind: 'as_needed',
			starts_at,
			reason: draft.reason.trim(),
			min_interval_hours: Number(draft.min_interval_hours),
			max_doses_24h: Number(draft.max_doses_24h)
		};
	const times = [...draft.times].sort();
	const every_days = Number(draft.every_days);
	const first = toCalendarDate(firstDoseTime(start, times));
	return {
		kind: 'times',
		starts_at:
			every_days > 1 && first.compare(toCalendarDate(start)) > 0
				? toZoned(first, timezone).toDate().toISOString()
				: starts_at,
		times,
		every_days
	};
}
export function sameSchedule(
	received: PrescriptionItem['schedule'],
	sent: PrescriptionSchedule
): boolean {
	const parsed = PrescriptionScheduleSchema.safeParse(received);
	if (!parsed.success) return false;
	const comparable = (value: PrescriptionSchedule) =>
		JSON.stringify(
			Object.entries({
				...value,
				starts_at: Date.parse(value.starts_at),
				...(value.kind === 'times' ? { times: [...value.times].sort() } : {})
			}).sort(([a], [b]) => a.localeCompare(b))
		);
	return comparable(parsed.data) === comparable(sent);
}
function joined(values: string[]) {
	return values.length > 1
		? `${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`
		: (values[0] ?? '');
}
function hours(value: number) {
	return value === 1 ? '1 hour' : `${value} hours`;
}
function inSentence(value: string) {
	return /^[A-Z][a-z]/.test(value) ? value[0].toLowerCase() + value.slice(1) : value;
}
function schedulePhrase(schedule: PrescriptionSchedule) {
	if (schedule.kind === 'once') return 'one dose only';
	if (schedule.kind === 'interval')
		return schedule.interval_hours === 1 ? 'every hour' : `every ${hours(schedule.interval_hours)}`;
	if (schedule.kind === 'as_needed')
		return `when needed for ${inSentence(schedule.reason)}, at least ${hours(schedule.min_interval_hours)} apart, no more than ${schedule.max_doses_24h} ${schedule.max_doses_24h === 1 ? 'dose' : 'doses'} in 24 hours`;
	const count = schedule.times.length;
	const often =
		schedule.every_days > 1
			? `every ${schedule.every_days} days`
			: count === 1
				? 'once a day'
				: count === 2
					? 'twice a day'
					: `${count} times a day`;
	return `${often} at ${joined([...schedule.times].sort())}`;
}
function startLabel(schedule: PrescriptionSchedule) {
	return schedule.kind === 'once'
		? 'Due'
		: schedule.kind === 'as_needed'
			? 'Can be given from'
			: 'First dose';
}
function firstDose(schedule: PrescriptionSchedule, timezone: string) {
	const start = parseAbsolute(schedule.starts_at, timezone);
	return schedule.kind === 'times' ? firstDoseTime(start, [...schedule.times].sort()) : start;
}
function dayAndTime(value: ZonedDateTime, relative: boolean) {
	const instant = value.toDate();
	const time = new Intl.DateTimeFormat('en-GB', {
		timeZone: value.timeZone,
		timeStyle: 'short'
	}).format(instant);
	const days = toCalendarDate(value).compare(today(value.timeZone));
	const near = relative ? { '-1': 'yesterday', '0': 'today', '1': 'tomorrow' }[String(days)] : '';
	const day =
		near ||
		new Intl.DateTimeFormat('en-GB', { timeZone: value.timeZone, dateStyle: 'medium' }).format(
			instant
		);
	return `${day}, ${time}`;
}
const routeWords: Record<string, string> = {
	oral: 'by mouth',
	intravenous: 'into a vein',
	intramuscular: 'into a muscle',
	subcutaneous: 'under the skin',
	inhaled: 'inhaled',
	topical: 'on the skin',
	rectal: 'into the rectum',
	eye: 'into the eye',
	ear: 'into the ear'
};
const unitWords: Record<string, [string, string]> = {
	microgram: ['microgram', 'micrograms'],
	international_unit: ['international unit', 'international units'],
	tablet: ['tablet', 'tablets'],
	capsule: ['capsule', 'capsules'],
	ampoule: ['ampoule', 'ampoules'],
	vial: ['vial', 'vials'],
	puff: ['puff', 'puffs'],
	drop: ['drop', 'drops'],
	application: ['application', 'applications']
};
export function doseUnit(value: string, unit: string) {
	return unitWords[unit]?.[Number(value) === 1 ? 0 : 1] ?? unit;
}
export function describeDose(dose: { dose_value: string; dose_unit: string; route: string }) {
	return `${dose.dose_value} ${doseUnit(dose.dose_value, dose.dose_unit)} ${routeWords[dose.route] ?? dose.route}`;
}
export function describePrescription(line: PrescriptionLine, timezone: string) {
	const { schedule } = line;
	const length =
		schedule.kind === 'once'
			? ''
			: line.duration_value === null
				? ', until stopped'
				: `, for ${line.duration_value} ${line.duration_unit === 'wk' ? 'week' : 'day'}${line.duration_value === 1 ? '' : 's'}`;
	return `${describeDose(line)}, ${schedulePhrase(schedule)}${length}. ${startLabel(schedule)} ${dayAndTime(firstDose(schedule, timezone), true)}.`;
}
export function describeStoredSchedule(item: PrescriptionItem, timezone: string) {
	const parsed = PrescriptionScheduleSchema.safeParse(item.schedule);
	if (!parsed.success) return '';
	try {
		const phrase = schedulePhrase(parsed.data);
		return `${phrase[0].toUpperCase()}${phrase.slice(1)}. ${startLabel(parsed.data)} ${dayAndTime(firstDose(parsed.data, item.schedule_timezone ?? timezone), false)}.`;
	} catch {
		return '';
	}
}
export function prescriptionLine(
	draft: PrescriptionDraft,
	product: PrescriptionCatalogueItem,
	timezone: string
) {
	const open = draft.until_stopped || draft.how_often === 'once';
	return {
		medication_uid: product.uid,
		medication_version: product.version,
		expected_catalogue_revision: product.catalogue_revision,
		...(draft.matched_alias ? { matched_alias: draft.matched_alias } : {}),
		...(draft.give_on_site ? { give_on_site: true as const } : {}),
		dose_value: draft.dose_value,
		dose_unit: draft.dose_unit,
		route: draft.route,
		schedule: buildSchedule(draft, timezone),
		duration_value: open ? null : Number(draft.duration_value),
		duration_unit: open ? null : draft.duration_unit,
		patient_instructions: draft.patient_instructions,
		notes: draft.notes
	};
}
