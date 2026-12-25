import { describe, expect, it } from 'vitest';
import {
	QuickPatientSchema,
	registrationBio,
	registrationBirthDate,
	currentPatientLink,
	canDismissMatches,
	LinkConfirmationSchema
} from './patient-registration';
const bio = {
	first_name: ' Amara ',
	last_name: 'Okafor',
	other_name: '',
	date_of_birth: '1992-03-15',
	gender: 'female' as const,
	nin: ''
};
describe('quick patient registration', () => {
	it('accepts minimal identity without middle name or NIN and normalizes empty optional fields', () => {
		expect(registrationBio(bio)).toEqual({
			...bio,
			first_name: 'Amara',
			other_name: null,
			nin: null
		});
	});
	it.each([
		{ first_name: '  ' },
		{ last_name: 'x'.repeat(101) },
		{ date_of_birth: '2999-01-01' },
		{ date_of_birth: '2026-02-31' },
		{ gender: '' },
		{ nin: '123' }
	])('rejects invalid identity %j', (change) => {
		expect(QuickPatientSchema.safeParse({ ...bio, ...change }).success).toBe(false);
	});
	const estimate = { birth_mode: 'estimated_age' as const, date_of_birth: '', age_value: '45' };
	it('sends exactly one of the date and the estimated age', () => {
		const known = registrationBio({ ...bio, age_value: '45' });
		expect(known).not.toHaveProperty('estimated_age');
		expect(known).not.toHaveProperty('birth_mode');
		const estimated = registrationBio({ ...bio, ...estimate, date_of_birth: '1992-03-15' });
		expect(estimated).not.toHaveProperty('date_of_birth');
		expect(estimated.estimated_age).toEqual({ value: 45, unit: 'years' });
		expect(registrationBirthDate(estimated)).toBe('About 45 years');
		expect(registrationBirthDate(known)).toBe('15 Mar 1992');
	});
	it.each([
		['0', 'years', true],
		['120', 'years', true],
		['121', 'years', false],
		['23', 'months', true],
		['24', 'months', false],
		['', 'years', false],
		['4.5', 'years', false],
		['-1', 'years', false]
	] as const)('checks an estimate of %s %s', (age_value, age_unit, valid) => {
		expect(QuickPatientSchema.safeParse({ ...bio, ...estimate, age_value, age_unit }).success).toBe(
			valid
		);
	});
	it('reports a missing birth date together with a missing name', () => {
		const result = QuickPatientSchema.safeParse({ ...bio, first_name: '', date_of_birth: '' });
		expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual([
			'date_of_birth',
			'first_name'
		]);
	});
	it('uses an actual current-tenant link rather than array truthiness', () => {
		const candidate = {
			uid: 'patient',
			patient_tenant_links: []
		} as unknown as PatientSearchResultItem;
		expect(currentPatientLink(candidate, 'tenant')).toBeUndefined();
		candidate.patient_tenant_links = null;
		expect(currentPatientLink(candidate, 'tenant')).toBeUndefined();
		candidate.patient_tenant_links = [
			{ patient_uid: 'patient', tenant_uid: 'other' },
			{ patient_uid: 'patient', tenant_uid: 'tenant' }
		] as PatientTenantLinkItem[];
		expect(currentPatientLink(candidate, 'tenant')?.tenant_uid).toBe('tenant');
	});
	it('never allows ambiguous or confirmed matches to be dismissed as merely possible', () => {
		expect(canDismissMatches({ exists: true, confidence: 'ambiguous', candidates: [] })).toBe(
			false
		);
		expect(
			canDismissMatches({
				exists: true,
				confidence: 'confirmed',
				candidates: [{} as PatientSearchResultItem]
			})
		).toBe(false);
		expect(
			canDismissMatches({
				exists: true,
				confidence: 'possible',
				candidates: [{} as PatientSearchResultItem]
			})
		).toBe(true);
	});
	it('requires an explicit confirmation and supported method', () => {
		expect(
			LinkConfirmationSchema.safeParse({
				identity_confirmed: false,
				confirmation_method: 'patient_or_guardian',
				confirmation_note: ''
			}).success
		).toBe(false);
		expect(
			LinkConfirmationSchema.safeParse({
				identity_confirmed: true,
				confirmation_method: '',
				confirmation_note: ''
			}).success
		).toBe(false);
	});
});
