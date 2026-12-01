import type { TenantCorrectionParams } from '$lib/utils/tenant-correction-requests';
import { IDENTITY_CORRECTIONS, TENANT_IDENTITY_CORRECTIONS } from '$lib/constants/api';
export const corrections = {
	root: (session: string) => [IDENTITY_CORRECTIONS, session] as const,
	all: (session: string, patient = '') => [...corrections.root(session), patient] as const,
	tenantList(session: string, params: TenantCorrectionParams) {
		return {
			path: TENANT_IDENTITY_CORRECTIONS,
			params: { ...params },
			keys: () => [...corrections.root(session), 'tenant-list', { ...params }] as const
		};
	},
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
