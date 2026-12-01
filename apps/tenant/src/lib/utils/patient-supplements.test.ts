import { expect, it } from 'vitest';
import {
	blankFullRegistration,
	registrationSupplements,
	PersonalContactSchema,
	ContactPersonsSchema,
	InsuranceDetailsSchema
} from './patient-supplements';
it('omits all blank or disabled optional sections without inventing patient data', () => {
	const draft = blankFullRegistration();
	draft.contacts.first.email = 'invalid';
	draft.insurance.insurance_type = 'old details';
	draft.personal.country = 'x'.repeat(200);
	expect(Object.values(registrationSupplements(draft))).toEqual(Array(7).fill(null));
});
it('normalizes available contact details and preserves unavailable phones as null', () => {
	const draft = blankFullRegistration();
	draft.personal.email = ' amara@example.com ';
	draft.personal.nationality = ' Nigerian ';
	const result = registrationSupplements(draft);
	expect(result.contact).toEqual({
		email: 'amara@example.com',
		primary_phone: null,
		secondary_phone: null,
		is_primary: true
	});
	expect(result.details?.nationality).toBe('Nigerian');
});
it('validates enabled addresses and contact details without requiring optional data', () => {
	const draft = blankFullRegistration();
	draft.personal.add_address = true;
	expect(PersonalContactSchema.safeParse(draft.personal).success).toBe(false);
	draft.personal.address = ' 12 Example Street ';
	expect(registrationSupplements(draft).address).toEqual({
		address: '12 Example Street',
		lga: null,
		state: null,
		country: null,
		zip_code: null,
		is_current: true
	});
	draft.personal.email = 'invalid';
	expect(PersonalContactSchema.safeParse(draft.personal).success).toBe(false);
});
it('requires enough information for enabled contact persons and sets explicit roles and priority', () => {
	const draft = blankFullRegistration();
	draft.contacts.add_first = true;
	expect(ContactPersonsSchema.safeParse(draft.contacts).success).toBe(false);
	draft.contacts.first = {
		full_name: ' Chidi Okafor ',
		relationship_to_patient: 'Sibling',
		primary_phone: '08031234567',
		secondary_phone: '',
		email: '',
		street_address: ''
	};
	draft.contacts.add_second = true;
	draft.contacts.second = { ...draft.contacts.first, full_name: 'Nneka Okafor' };
	draft.contacts.add_kin = true;
	draft.contacts.kin = { ...draft.contacts.first, full_name: 'Ife Okafor' };
	const result = registrationSupplements(draft);
	expect(result.first_emergency_contact).toMatchObject({
		full_name: 'Chidi Okafor',
		primary_phone: '+2348031234567',
		role: 'emergency_contact',
		priority: 1,
		secondary_phone: null
	});
	expect(result.second_emergency_contact?.priority).toBe(2);
	expect(result.next_of_kin).toMatchObject({ role: 'next_of_kin', priority: 1 });
});
it('does not save enabled insurance without a type or impose an invented coverage check', () => {
	const draft = blankFullRegistration();
	draft.insurance.add_insurance = true;
	expect(InsuranceDetailsSchema.safeParse(draft.insurance).success).toBe(false);
	draft.insurance.insurance_type = 'HMO';
	expect(registrationSupplements(draft).insurance).toEqual({
		insurance_type: 'HMO',
		provider_name: null,
		enrollee_id: null,
		plan_name: null,
		is_primary: true
	});
});
it('keeps draft contact objects independent and rejects a second emergency slot without the first', () => {
	const draft = blankFullRegistration();
	draft.contacts.first.full_name = 'Chidi';
	expect(draft.contacts.kin.full_name).toBe('');
	draft.contacts.add_second = true;
	expect(ContactPersonsSchema.safeParse(draft.contacts).success).toBe(false);
});
