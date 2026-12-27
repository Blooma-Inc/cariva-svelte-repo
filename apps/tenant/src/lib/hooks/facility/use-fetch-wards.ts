import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { facility } from './fetch-key-factory';

export function useFetchWards(branch_uid: () => string, enabled: () => boolean) {
	return createQuery(() => {
		const meta = facility.getWards(branch_uid());
		return {
			queryKey: meta.keys(),
			meta,
			enabled: browser && enabled() && Boolean(branch_uid()),
			select: (response: CarivaServerResp<WardItem[], OffsetPagination>) => response.data
		};
	});
}
