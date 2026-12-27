import { FACILITY } from '$lib/constants/api';

export const facility = {
	getOverview(branch_uid: string) {
		return {
			path: FACILITY.OVERVIEW.replace(':branch_uid', branch_uid),
			keys: () => [FACILITY.OVERVIEW, branch_uid] as const
		};
	},
	getWards(branch_uid: string) {
		return {
			path: FACILITY.WARDS.replace(':branch_uid', branch_uid),
			params: { limit: 100, offset: 0 },
			keys: () => [FACILITY.WARDS, branch_uid] as const
		};
	},
	allBeds: (branch_uid: string) => [FACILITY.BEDS, branch_uid] as const,
	getBeds(branch_uid: string, params: BedQueryParams) {
		const queryParams = { ...params };
		return {
			path: FACILITY.BEDS.replace(':branch_uid', branch_uid),
			params: queryParams,
			keys: () => [...facility.allBeds(branch_uid), queryParams] as const
		};
	}
};
