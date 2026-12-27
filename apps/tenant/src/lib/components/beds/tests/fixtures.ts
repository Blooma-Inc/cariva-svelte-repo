import { QueryClient } from '@tanstack/svelte-query';
import server from '$lib/requests';
import { ids, uid } from '$lib/components/admissions/tests/fixtures';

export const bed = (number: number, over: Partial<BedItem> = {}) =>
	({
		uid: uid(100 + number),
		tenant_uid: ids.tenant,
		branch_uid: ids.branch,
		ward_uid: ids.ward,
		ward_name: 'Male ward',
		label: `Bed ${number}`,
		room_label: null,
		status: 'in_service',
		status_note: null,
		is_active: true,
		is_occupied: false,
		is_available: true,
		...over
	}) as BedItem;
export const occupied = { is_occupied: true, is_available: false };
export const overview = (over: Partial<WardOverview> = {}) => {
	const beds = { total_beds: 4, occupied_beds: 1, available_beds: 2, occupancy_percentage: 25 };
	return {
		total_wards: 1,
		active_wards: 1,
		beds,
		wards: [
			{
				uid: ids.ward,
				name: 'Male ward',
				gender_policy: 'male',
				location_note: 'Ground floor',
				is_active: true,
				capacity: 6,
				beds,
				...over
			}
		]
	} as unknown as FacilityOverview;
};
export const createClient = () =>
	new QueryClient({
		defaultOptions: {
			queries: {
				retry: false,
				gcTime: Infinity,
				queryFn: async ({ meta }) =>
					(await server.get(meta?.path as string, { params: meta?.params })).data
			}
		}
	});
