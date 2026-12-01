import { expect, it } from 'vitest';
import {
	profileForm,
	profileValues,
	ProfileRecordSchema,
	matchesProfile
} from './patient-profile-edit';

it('whitelists section fields and excludes identity and record IDs from writes', () => {
	const form = profileForm('contacts', {
		uid: 'contact',
		first_name: 'Hidden',
		email: 'person@example.test',
		primary_phone: '08031234567',
		is_primary: true
	});
	expect(profileValues(form)).toEqual({
		email: 'person@example.test',
		primary_phone: '+2348031234567',
		secondary_phone: null,
		is_primary: true
	});
	expect(profileValues(form)).not.toHaveProperty('uid');
	expect(profileValues(form)).not.toHaveProperty('first_name');
});
it('requires usable contact information, address and insurance type', () => {
	for (const section of ['contacts', 'addresses', 'insurances'] as const)
		expect(ProfileRecordSchema.safeParse(profileForm(section)).success).toBe(false);
});
it('validates only the selected section and clears optional values explicitly', () => {
	expect(profileValues(profileForm('personal_detail'))).toEqual({
		nationality: null,
		state_of_origin: null,
		lga_of_origin: null,
		religion: null,
		occupation: null,
		education_level: null
	});
	expect(
		profileValues(profileForm('addresses', { address: '10 Example Street', is_current: true }))
	).toMatchObject({ address: '10 Example Street', is_current: true });
});
it('requires contact-person identity and valid phone information', () => {
	const form = profileForm('contact_persons', {
		full_name: 'Amara Example',
		relationship_to_patient: 'Sibling',
		primary_phone: '08031234567',
		role: 'next_of_kin',
		priority: 2
	});
	expect(ProfileRecordSchema.safeParse(form).success).toBe(true);
	expect(profileValues(form)).toMatchObject({
		role: 'next_of_kin',
		priority: 2,
		primary_phone: '+2348031234567'
	});
	form.primary_phone = '123';
	expect(ProfileRecordSchema.safeParse(form).success).toBe(false);
});
it('rejects profiles from another patient or tenant link and invalid revisions', () => {
	const profile = {
		patient_uid: 'patient',
		patient_tenant_link_uid: 'link',
		revision: 0
	} as TenantPatientProfile;
	expect(matchesProfile(profile, 'patient', 'link')).toBe(true);
	expect(matchesProfile(profile, 'patient', 'other-link')).toBe(false);
	expect(matchesProfile(profile, 'other-patient', 'link')).toBe(false);
	expect(matchesProfile({ ...profile, revision: -1 }, 'patient', 'link')).toBe(false);
});
