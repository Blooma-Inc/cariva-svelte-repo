import { PATIENTS } from '$lib/constants/api';
import type { PatientRegistrySearch } from '$routes/(protected)/patients/register/components/registry-search.svelte';
import type {
	RegistrationBio,
	RegistrationPayload,
	LinkConfirmation
} from '$lib/utils/patient-registration';
import server from './index';

export const getPatientRegistrySearch = async (params: PatientRegistrySearch) =>
	await server.get<CarivaServerResp<Array<PatientSearchResultItem>>>(PATIENTS.REGISTRY_SEARCH, {
		params
	});

export const postCheckExisting = async (payload: RegistrationBio) =>
	await server.post<CarivaServerResp<PatientExistenceCheckResult>>(
		PATIENTS.CHECK_EXISTING,
		payload
	);

export const postPatientRegistration = (payload: RegistrationPayload, key: string) =>
	server.post<CarivaServerResp<PatientRegistrationResult>>(PATIENTS.REGISTER, payload, {
		params: { response_format: 'details' },
		headers: { 'Idempotency-Key': key }
	});

export const postLinkPatientToTenant = (
	patient_uid: string,
	payload: LinkConfirmation,
	key: string
) =>
	server.post<CarivaServerResp<PatientRegistrationResult>>(
		PATIENTS.LINK_TO_TENANT.replace(':patient_uid', patient_uid),
		payload,
		{
			params: { response_format: 'details' },
			headers: { 'Idempotency-Key': key }
		}
	);
