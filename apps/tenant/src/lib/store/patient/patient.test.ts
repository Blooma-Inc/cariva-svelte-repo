import { beforeEach, expect, it, vi } from 'vitest';
import PatientStore from './index.svelte';
import type { RootStore } from '../index.svelte';
import { patientSession, registrationBio } from '$lib/utils/patient-registration';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	postCheckExisting,
	postPatientRegistration,
	postLinkPatientToTenant
} from '$lib/requests/patient';
vi.mock('$lib/requests/patient', () => ({
	postCheckExisting: vi.fn(),
	postPatientRegistration: vi.fn(),
	postLinkPatientToTenant: vi.fn(),
	getPatientRegistrySearch: vi.fn()
}));
const bio = registrationBio({
	first_name: 'Amara',
	last_name: 'Okafor',
	other_name: '',
	date_of_birth: '1992-03-15',
	gender: 'female',
	nin: ''
});
const payload = {
	bio,
	dismissed_candidate_uids: [] as string[],
	dismissal_reason: null as string | null,
	was_ambiguous_check: false
};
const result = {
	patient_uid: '11111111-1111-4111-8111-111111111111',
	patient_tenant_link_uid: '22222222-2222-4222-8222-222222222222',
	patient_no: 'CAR/DEMO/1',
	outcome: 'created'
};
function setup() {
	const grants: string[] = Object.values(PERMISSIONS);
	const root = {
		AppStore: { currentTenant: { uid: 'tenant' } },
		AuthStore: {
			accessToken: `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: 'actor', tenant_uid: 'tenant', branch_uid: 'branch' } })).toString('base64url')}.signature`
		},
		PermissionStore: { can: (p: string) => grants.includes(p) }
	} as unknown as RootStore;
	return { root, grants, session: patientSession(root), store: new PatientStore(root) };
}
beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(postCheckExisting).mockResolvedValue({
		data: { data: { exists: false, confidence: null, candidates: [] } }
	} as never);
	vi.mocked(postPatientRegistration).mockResolvedValue({ data: { data: result } } as never);
});
it('requires the complete permission bundle and a prior check before creating', async () => {
	const { store, session, grants } = setup();
	await store.registerPatient(payload, session);
	expect(postPatientRegistration).not.toHaveBeenCalled();
	grants.splice(grants.indexOf(PERMISSIONS.PATIENTS_REGISTRY_SEARCH), 1);
	await store.checkExistingPatients(bio, session);
	expect(postCheckExisting).not.toHaveBeenCalled();
});
it('returns the created identity and keeps an uncertain retry on the same key', async () => {
	const { store, session } = setup();
	await store.checkExistingPatients(bio, session);
	vi.mocked(postPatientRegistration).mockRejectedValueOnce(new Error('Connection lost'));
	expect(await store.registerPatient(payload, session)).toBeUndefined();
	expect(await store.registerPatient(payload, session)).toEqual(result);
	expect(vi.mocked(postPatientRegistration).mock.calls[0][1]).toBe(
		vi.mocked(postPatientRegistration).mock.calls[1][1]
	);
});
it('does not reuse a successful operation key for a new registration', async () => {
	const { store, session } = setup();
	await store.checkExistingPatients(bio, session);
	await store.registerPatient(payload, session);
	await store.checkExistingPatients(bio, session);
	await store.registerPatient(payload, session);
	expect(vi.mocked(postPatientRegistration).mock.calls[0][1]).not.toBe(
		vi.mocked(postPatientRegistration).mock.calls[1][1]
	);
});
it('requires explicit dismissal of every possible match with a reason', async () => {
	const { store, session } = setup();
	vi.mocked(postCheckExisting).mockResolvedValue({
		data: { data: { exists: true, confidence: 'possible', candidates: [{ uid: 'candidate' }] } }
	} as never);
	await store.checkExistingPatients(bio, session);
	await store.registerPatient(payload, session);
	expect(postPatientRegistration).not.toHaveBeenCalled();
	await store.registerPatient(
		{
			...payload,
			dismissed_candidate_uids: ['candidate'],
			dismissal_reason: 'Patient confirmed these are different people.'
		},
		session
	);
	expect(postPatientRegistration).toHaveBeenCalledTimes(1);
});
it('blocks ambiguous registration without candidates', async () => {
	const { store, session } = setup();
	vi.mocked(postCheckExisting).mockResolvedValue({
		data: { data: { exists: true, confidence: 'ambiguous', candidates: [] } }
	} as never);
	await store.checkExistingPatients(bio, session);
	await store.registerPatient(payload, session);
	expect(postPatientRegistration).not.toHaveBeenCalled();
});
it('rejects linking without confirmation and then submits the staff attestation', async () => {
	const { store, session } = setup();
	vi.mocked(postCheckExisting).mockResolvedValue({
		data: {
			data: { exists: true, confidence: 'possible', candidates: [{ uid: result.patient_uid }] }
		}
	} as never);
	await store.checkExistingPatients(bio, session);
	const confirmation = {
		bio,
		identity_confirmed: true as const,
		confirmation_method: 'patient_or_guardian' as const,
		confirmation_note: ''
	};
	await store.linkPatientToTenant(
		result.patient_uid,
		{ ...confirmation, identity_confirmed: false } as never,
		session
	);
	expect(postLinkPatientToTenant).not.toHaveBeenCalled();
	vi.mocked(postLinkPatientToTenant).mockResolvedValue({
		data: { data: { ...result, outcome: 'linked' } }
	} as never);
	expect(
		(await store.linkPatientToTenant(result.patient_uid, confirmation, session))?.outcome
	).toBe('linked');
});
it('ignores late check results after a tenant change and prevents subsequent writes', async () => {
	const { store, root, session } = setup();
	let finish!: (value: never) => void;
	vi.mocked(postCheckExisting).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const pending = store.checkExistingPatients(bio, session);
	root.AppStore.currentTenant.uid = 'another-tenant';
	finish({ data: { data: { exists: false, confidence: null, candidates: [] } } } as never);
	expect(await pending).toBeUndefined();
	await store.registerPatient(payload, session);
	expect(postPatientRegistration).not.toHaveBeenCalled();
});
it('invalidates the prior duplicate decision after a conflict', async () => {
	const { store, session } = setup();
	await store.checkExistingPatients(bio, session);
	vi.mocked(postPatientRegistration).mockRejectedValueOnce({
		isAxiosError: true,
		response: { status: 409, data: { message: 'Review current matches.' } }
	});
	await store.registerPatient(payload, session);
	expect(store.conflict).toBe(true);
	await store.registerPatient(payload, session);
	expect(postPatientRegistration).toHaveBeenCalledTimes(1);
});
