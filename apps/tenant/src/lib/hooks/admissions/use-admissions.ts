import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { AdmissionItemSchema } from '$lib/validators/admissions';
import { admissionSession, canAccessAdmissions, matchesAdmission } from '$lib/utils/admissions';
import { admissions } from './fetch-key-factory';

export function useAdmissions(
	scope: () => AdmissionScope,
	params: () => AdmissionQueryParams,
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { tenantUid: scope().tenantUid, branchUid: scope().branchUid };
		const session = admissionSession(stores);
		const filters = { ...params() };
		const meta = admissions.read(context, 'list', filters);
		const allowed = () =>
			enabled() &&
			context.tenantUid === scope().tenantUid &&
			context.branchUid === scope().branchUid &&
			session === admissionSession(stores) &&
			canAccessAdmissions(stores, context);
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your admission access or branch session changed.');
				const response = (
					await server.get<CarivaServerResp<unknown, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				const data: AdmissionItem[] = z.array(AdmissionItemSchema).parse(response.data);
				if (
					!allowed() ||
					data.some(
						(item) =>
							!matchesAdmission(item, context) ||
							(!!filters.patient_uid && item.patient_uid !== filters.patient_uid)
					)
				)
					throw new Error('Admissions do not match this branch session.');
				return { ...response, data };
			}
		};
	});
}
