import { getLocalTimeZone, parseDate, today } from '@internationalized/date';
export const patientTabs = [
	'demographics',
	'corrections',
	'appointments',
	'encounters',
	'vitals',
	'allergies',
	'investigations',
	'insurance'
] as const;
export type PatientTab = (typeof patientTabs)[number];
export function patientTab(
	value: string | null,
	encountersAllowed: boolean,
	appointmentsAllowed = false,
	correctionsAllowed = false,
	vitalsAllowed = false,
	allergiesAllowed = false,
	investigationsAllowed = false
): PatientTab {
	return patientTabs.includes(value as PatientTab) &&
		(value !== 'encounters' || encountersAllowed) &&
		(value !== 'appointments' || appointmentsAllowed) &&
		(value !== 'vitals' || vitalsAllowed) &&
		(value !== 'allergies' || allergiesAllowed) &&
		(value !== 'investigations' || investigationsAllowed) &&
		(value !== 'corrections' || correctionsAllowed)
		? (value as PatientTab)
		: 'demographics';
}
export function patientName(patient: PatientItem) {
	return [patient.first_name, patient.other_name, patient.last_name].filter(Boolean).join(' ');
}
type BirthDate = Pick<PatientItem, 'date_of_birth' | 'birth_date_precision'>;
export function isEstimated(patient: BirthDate) {
	return patient.birth_date_precision === 'estimated';
}
export function estimatedAge({ value, unit }: EstimatedAge) {
	const single = unit === 'years' ? 'year' : 'month';
	return value < 1 ? `Under 1 ${single}` : `About ${value} ${value === 1 ? single : unit}`;
}
export function patientAge(patient: BirthDate, asOf = today(getLocalTimeZone()).toString()) {
	try {
		const born = parseDate(patient.date_of_birth),
			date = parseDate(asOf);
		if (isEstimated(patient)) {
			const months = (date.year - born.year) * 12 + date.month - born.month;
			return months < 24 && born.month !== 1
				? estimatedAge({ value: months, unit: 'months' })
				: estimatedAge({ value: Math.floor(months / 12), unit: 'years' });
		}
		if (born.compare(date) > 0) return '-';
		let years = date.year - born.year;
		if (date.month < born.month || (date.month === born.month && date.day < born.day)) years--;
		return `${years} ${years === 1 ? 'year' : 'years'}`;
	} catch {
		return '-';
	}
}
export function patientBirthDate(patient: BirthDate, asOf?: string) {
	return isEstimated(patient) ? patientAge(patient, asOf) : patientDate(patient.date_of_birth);
}
export function patientDate(value: string) {
	try {
		const date = parseDate(value.slice(0, 10));
		return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(
			date.toDate('UTC')
		);
	} catch {
		return '-';
	}
}
export function primaryInsurance(patient: PatientProfileItem) {
	return patient.insurances.find((item) => item.is_primary) ?? patient.insurances[0];
}
