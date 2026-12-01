import { expect, it } from 'vitest';
import { IdentityProposalSchema, proposedIdentity } from './identity-proposal';
const input = {
	selected: ['other_name'] as ['other_name'],
	first_name: 'Amara',
	last_name: 'Example',
	other_name: '',
	date_of_birth: '1992-03-15',
	gender: 'female',
	nin: '',
	reason: 'Correcting the recorded name.',
	verification_method: 'patient_or_guardian' as const,
	verification_reference: ''
};
it('sends only explicitly selected identity fields and supports clearing optional values', () => {
	expect(proposedIdentity(input)).toEqual({ other_name: null });
	expect(proposedIdentity({ ...input, selected: ['nin'], nin: '12345678901' })).toEqual({
		nin: '12345678901'
	});
});
it('requires a selected correction, explanation, verification and valid selected values', () => {
	expect(IdentityProposalSchema.safeParse({ ...input, selected: [] }).success).toBe(false);
	expect(IdentityProposalSchema.safeParse({ ...input, reason: 'x' }).success).toBe(false);
	expect(
		IdentityProposalSchema.safeParse({ ...input, selected: ['nin'], nin: '123' }).success
	).toBe(false);
	expect(
		IdentityProposalSchema.safeParse({
			...input,
			selected: ['date_of_birth'],
			date_of_birth: '2026-02-31'
		}).success
	).toBe(false);
	expect(
		IdentityProposalSchema.safeParse({ ...input, selected: ['first_name'], first_name: '' }).success
	).toBe(false);
});
