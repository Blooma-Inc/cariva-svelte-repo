import { describe, expect, it } from 'vitest';
import {
	QuickPatientSchema,
	registrationBio,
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
