import { expect, it } from 'vitest';
import {
	isEstimated,
	patientAge,
	patientBirthDate,
	patientDate,
	patientName,
	patientTab,
	primaryInsurance
} from './patient-profile';
it('uses a safe tab fallback and does not expose the encounters tab without access', () => {
	expect(patientTab('encounters', true)).toBe('encounters');
	expect(patientTab('appointments', true, true)).toBe('appointments');
	expect(patientTab('appointments', true, false)).toBe('demographics');
	expect(patientTab('encounters', false)).toBe('demographics');
	expect(patientTab('insurance', false)).toBe('insurance');
	expect(patientTab('corrections', true, true, true)).toBe('corrections');
	expect(patientTab('corrections', true, true, false)).toBe('demographics');
	expect(patientTab('unknown', true)).toBe('demographics');
	expect(patientTab('consents', true)).toBe('demographics');
	expect(patientTab('timeline', true)).toBe('demographics');
	expect(patientTab('vitals', true, true, true)).toBe('demographics');
	expect(patientTab('vitals', true, true, true, true)).toBe('vitals');
	expect(patientTab(null, true)).toBe('demographics');
});
const exact = (date_of_birth: string) => ({
	date_of_birth,
	birth_date_precision: 'exact' as const
});
const estimated = (date_of_birth: string) => ({
	date_of_birth,
	birth_date_precision: 'estimated' as const
});
it('calculates age around birthdays and rejects future or malformed birth dates', () => {
	expect(patientAge(exact('1992-03-15'), '2026-03-14')).toBe('33 years');
	expect(patientAge(exact('1992-03-15'), '2026-03-15')).toBe('34 years');
	expect(patientAge(exact('2025-03-15'), '2026-03-15')).toBe('1 year');
	expect(patientAge(exact('2027-03-15'), '2026-03-15')).toBe('-');
	expect(patientAge(exact('invalid'), '2026-03-15')).toBe('-');
	expect(patientDate('1992-03-15')).toBe('15 Mar 1992');
	expect(patientDate('2026-02-31')).toBe('-');
});
it('retains other names and selects primary insurance without inferring coverage status', () => {
	expect(
		patientName({ first_name: 'Amara', other_name: 'Ada', last_name: 'Okafor' } as PatientItem)
	).toBe('Amara Ada Okafor');
	const secondary = { provider_name: 'Secondary', is_primary: false },
		primary = { provider_name: 'Primary', is_primary: true };
	expect(primaryInsurance({ insurances: [secondary, primary] } as PatientProfileItem)).toBe(
		primary
	);
	expect(primaryInsurance({ insurances: [] } as unknown as PatientProfileItem)).toBeUndefined();
});

it('shows an estimated patient as an approximate age and never as a date', () => {
	expect(patientAge(estimated('1981-01-01'), '2026-12-25')).toBe('About 45 years');
	expect(patientBirthDate(estimated('1981-01-01'), '2026-12-25')).toBe('About 45 years');
	expect(patientBirthDate(estimated('2026-04-01'), '2026-12-25')).toBe('About 8 months');
	expect(patientBirthDate(estimated('2024-11-01'), '2026-12-25')).toBe('About 2 years');
	expect(patientBirthDate(estimated('2025-01-01'), '2026-12-25')).toBe('About 1 year');
	expect(patientBirthDate(estimated('2026-01-01'), '2026-12-25')).toBe('Under 1 year');
	expect(patientBirthDate(estimated('2026-12-01'), '2026-12-25')).toBe('Under 1 month');
	expect(patientBirthDate(estimated('invalid'), '2026-12-25')).toBe('-');
	expect(patientBirthDate(exact('1981-01-01'), '2026-12-25')).toBe('1 Jan 1981');
	expect(isEstimated({ date_of_birth: '1981-01-01' } as PatientItem)).toBe(false);
});
