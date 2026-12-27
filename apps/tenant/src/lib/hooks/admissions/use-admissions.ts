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

export function useAdmission(
	scope: () => AdmissionScope,
	uid: () => string,
	enabled: () => boolean = () => true
) {
	return createQuery(() => {
		const context = { tenantUid: scope().tenantUid, branchUid: scope().branchUid };
		const session = admissionSession(stores);
		const id = uid();
		const meta = admissions.read(context, 'detail', {}, id);
		const allowed = () =>
			enabled() &&
			!!id &&
			id === uid() &&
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
				const response = await server.get<CarivaServerResp<unknown>>(meta.path, { signal });
				const item: AdmissionItem = AdmissionItemSchema.parse(response.data.data);
				if (!allowed() || item.uid !== id || !matchesAdmission(item, context))
					throw new Error('The admission does not match this branch session.');
				return item;
			}
		};
	});
}

export function useBedOccupant(
	scope: () => AdmissionScope,
	bed: () => Pick<BedItem, 'uid' | 'ward_uid'>,
	enabled: () => boolean
) {
	return createQuery(() => {
		const context = { tenantUid: scope().tenantUid, branchUid: scope().branchUid };
		const session = admissionSession(stores);
		const { uid, ward_uid } = bed();
		const params = { status: 'admitted', ward_uid, limit: 100 };
		const meta = admissions.read(context, 'list', params);
		const allowed = () =>
			enabled() &&
			uid === bed().uid &&
			session === admissionSession(stores) &&
			canAccessAdmissions(stores, context);
		return {
			queryKey: [...meta.keys(session), 'occupant', uid],
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				let offset = 0;
				while (true) {
					if (!allowed() || signal.aborted)
						throw new Error('Your admission access or branch session changed.');
					const { data: rows, meta: page } = (
						await server.get<CarivaServerResp<unknown[], OffsetPagination>>(meta.path, {
							params: { ...params, offset },
							signal
						})
					).data;
					const items: AdmissionItem[] = z.array(AdmissionItemSchema).parse(rows);
					if (!allowed() || items.some((item) => !matchesAdmission(item, context)))
						throw new Error('Admissions do not match this branch session.');
					const occupant = items.find((item) => item.current_bed?.bed_uid === uid);
					if (occupant) return occupant;
					offset += items.length;
					if (!items.length || offset >= page.total) return null;
				}
			}
		};
	});
}
