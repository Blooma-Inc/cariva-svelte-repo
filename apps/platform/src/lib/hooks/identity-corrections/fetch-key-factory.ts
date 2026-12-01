import { IDENTITY_CORRECTIONS } from '$lib/constants/api';
export const corrections = {
	all: (session: string, patient = '') => [IDENTITY_CORRECTIONS, session, patient] as const,
	list(
		session: string,
		patient: string,
		params: { status?: string; offset: number; limit: number }
	) {
		return {
			path: IDENTITY_CORRECTIONS.replace(':patient_uid', patient),
			params: { ...params },
			keys: () => [...corrections.all(session, patient), { ...params }] as const
		};
	},
	detail(patient: string, request: string) {
		return `${IDENTITY_CORRECTIONS.replace(':patient_uid', patient)}/${request}`;
	}
};
