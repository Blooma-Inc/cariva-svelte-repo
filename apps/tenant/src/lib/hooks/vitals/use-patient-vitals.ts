import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import {
	canReadPatientVitals,
	matchesPatientVitals,
	patientVitalsSession
} from '$lib/utils/patient-vitals';
import { vitals } from './fetch-key-factory';

export function usePatientVitals(
	scope: () => PatientVitalsScope,
	params: () => PatientVitalsParams,
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { ...scope() };
		const session = patientVitalsSession(stores);
		const meta = vitals.patient(context, { ...params() });
		const allowed = () =>
			enabled() &&
			canReadPatientVitals(stores) &&
			!!context.patientUid &&
			!!context.linkUid &&
			context.tenantUid === stores.AppStore.currentTenant.uid &&
			context.tenantUid === scope().tenantUid &&
			context.patientUid === scope().patientUid &&
			context.linkUid === scope().linkUid &&
			session === patientVitalsSession(stores);
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your patient vitals access or session changed.');
				const response = (
					await server.get<CarivaServerResp<PatientVitalsItem[], OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				if (
					!allowed() ||
					!Array.isArray(response.data) ||
					response.data.some((row) => !matchesPatientVitals(row, context, meta.params.branch_uid))
				)
					throw new Error('Vitals history does not match this patient session.');
				return response;
			}
		};
	});
}
