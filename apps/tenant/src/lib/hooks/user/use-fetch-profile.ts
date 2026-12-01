import { stores } from '$lib/store/index.svelte';
import { createQuery } from '@tanstack/svelte-query';
import { user } from './fetch-key-factory';

export function useFetchUserProfile(
	enabled = true
): QueryHookResponse<UserProfileItem | undefined> {
	const query = createQuery(() => {
		const session = stores.AuthStore.sessionKey;
		const meta = user.getUserProfile(session);
		return {
			queryKey: meta.keys(),
			meta,
			enabled: enabled && !!session,
			select: (resp: CarivaServerResp<UserProfileItem>) => {
				if (session !== stores.AuthStore.sessionKey) throw new Error('Session changed.');
				return resp.data;
			}
		};
	});

	return {
		get data() {
			return query.data;
		},
		get isLoading() {
			return query.isLoading;
		},
		get error() {
			return query.error;
		},
		get status() {
			return query.status;
		},
		refetch: query.refetch
	};
}
