import { expect, it, vi } from 'vitest';
import server from './index';
import { postPatientRegistration, postLinkPatientToTenant } from './patient';
vi.mock('./index', () => ({ default: { post: vi.fn() } }));
it('opts into detailed results and sends an explicit stable retry key for create and link', async () => {
	const key = '11111111-1111-4111-8111-111111111111';
	const bio = {
		first_name: 'Amara',
		last_name: 'Okafor',
		other_name: null,
		date_of_birth: '1992-03-15',
		gender: 'female' as const,
		nin: null
	};
	const payload = {
		bio,
		dismissed_candidate_uids: [],
		dismissal_reason: null,
		was_ambiguous_check: false
	};
	await postPatientRegistration(payload, key);
	expect(server.post).toHaveBeenLastCalledWith(expect.stringContaining('/register'), payload, {
		params: { response_format: 'details' },
		headers: { 'Idempotency-Key': key }
	});
	const confirmation = {
		bio,
		identity_confirmed: true as const,
		confirmation_method: 'identity_document' as const,
		confirmation_note: ''
	};
	await postLinkPatientToTenant(key, confirmation, key);
	expect(server.post).toHaveBeenLastCalledWith(
		expect.stringContaining(`/${key}/link-to-tenant`),
		confirmation,
		{ params: { response_format: 'details' }, headers: { 'Idempotency-Key': key } }
	);
});
