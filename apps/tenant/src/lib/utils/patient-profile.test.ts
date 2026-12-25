import { expect, it } from 'vitest';
import {
	patientAge,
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
it('calculates age around birthdays and rejects future or malformed birth dates', () => {
	expect(patientAge('1992-03-15', '2026-03-14')).toBe('33 years');
	expect(patientAge('1992-03-15', '2026-03-15')).toBe('34 years');
	expect(patientAge('2025-03-15', '2026-03-15')).toBe('1 year');
	expect(patientAge('2027-03-15', '2026-03-15')).toBe('-');
	expect(patientAge('invalid', '2026-03-15')).toBe('-');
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
