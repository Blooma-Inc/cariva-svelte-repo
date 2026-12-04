import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	canAccessDiagnoses,
	diagnosisSession,
	matchesDiagnosis,
	sameDiagnosisScope
} from '$lib/utils/diagnoses';
import { diagnoses } from './fetch-key-factory';
export function useDiagnoses(
	scope: () => DiagnosisScope,
	params: () => object = () => ({ limit: 10, offset: 0 }),
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = diagnosisSession(stores);
		const meta = diagnoses.list(context, { ...params() });
		const allowed = () =>
			enabled() &&
			session === diagnosisSession(stores) &&
			sameDiagnosisScope(context, scope()) &&
			canAccessDiagnoses(stores, context);
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your diagnosis access or session changed.');
				const response = (
					await server.get<CarivaServerResp<DiagnosisItem[], OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				if (
					!allowed() ||
					!Array.isArray(response.data) ||
					response.data.some((item) => !matchesDiagnosis(item, context))
				)
					throw new Error('Diagnoses do not match this authorized encounter session.');
				return response;
			}
		};
	});
}
export function useDiagnosisCodes(
	params: () => { search: string; limit: number; offset: number },
	enabled: () => boolean
) {
	return createQuery(() => {
		const session = diagnosisSession(stores);
		const tenant = stores.AppStore.currentTenant.uid ?? '';
		const meta = diagnoses.catalog(tenant, session, { ...params(), selectable_only: true });
		const allowed = () =>
			enabled() &&
			!!session &&
			session === diagnosisSession(stores) &&
			tenant === stores.AppStore.currentTenant.uid &&
			stores.PermissionStore.can(PERMISSIONS.DIAGNOSES_READ);
		return {
			queryKey: meta.keys(),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 60_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your diagnosis catalog access changed.');
				const response = (
					await server.get<CarivaServerResp<DiagnosisCodeItem[], OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				if (
					!allowed() ||
					!Array.isArray(response.data) ||
					response.data.some(
						(item) =>
							!item.uid || !item.version || !item.code || !item.is_active || !item.is_selectable
					)
				)
					throw new Error('The diagnosis catalog returned unavailable entries.');
				return { ...response, requestParams: meta.params };
			}
		};
	});
}
