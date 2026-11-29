import { browser } from '$app/environment';
import { createInfiniteQuery, type InfiniteData } from '@tanstack/svelte-query';
import { decodeJwt } from 'jose';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';

type SelectMeta = { path: string; params?: object; keys: () => readonly unknown[] };
function session() {
	try {
		const { user } = decodeJwt<{ user: { uid: string; tenant_uid: string; branch_uid?: string } }>(
			stores.AuthStore.accessToken
		);
		return user.uid && user.tenant_uid === stores.AppStore.currentTenant.uid
			? JSON.stringify([user.uid, user.tenant_uid, user.branch_uid])
			: '';
	} catch {
		return '';
	}
}
export function useSelectPages<T extends { uid: string }>(
	metaFor: () => SelectMeta,
	enabled: () => boolean,
	validate: (item: T) => boolean = () => true
) {
	return createInfiniteQuery(() => {
		const meta = metaFor();
		const params = { ...meta.params };
		const viewer = session();
		const tenant = stores.AppStore.currentTenant.uid;
		const scope = JSON.stringify([meta.path, params, meta.keys()]);
		const allowed = () =>
			!!viewer &&
			viewer === session() &&
			enabled() &&
			scope === JSON.stringify([metaFor().path, metaFor().params ?? {}, metaFor().keys()]);
		return {
			queryKey: [...meta.keys(), tenant, 'select-pages', params, viewer],
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			select: (data: InfiniteData<CarivaServerResp<T[], OffsetPagination>, number>) => {
				const seen = new Set<string>();
				return {
					...data,
					pages: data.pages.map((page) => ({
						...page,
						data: page.data.filter((item) => {
							if (seen.has(item.uid)) return false;
							seen.add(item.uid);
							return true;
						})
					}))
				};
			},
			initialPageParam: 0,
			queryFn: async ({ signal, pageParam }) => {
				if (!allowed() || signal.aborted)
					throw new Error('Your selection access or session changed.');
				const response = (
					await server.get<CarivaServerResp<T[], OffsetPagination>>(meta.path, {
						signal,
						params: { ...params, offset: pageParam }
					})
				).data;
				if (
					!allowed() ||
					response.data.some(
						(item) =>
							!validate(item) ||
							(typeof item === 'object' &&
								item !== null &&
								'tenant_uid' in item &&
								item.tenant_uid !== tenant)
					)
				)
					throw new Error('Options do not match the current selection context.');
				return response;
			},
			getNextPageParam: (lastPage, _pages, lastOffset) =>
				lastPage.data.length && lastOffset + lastPage.data.length < lastPage.meta.total
					? lastOffset + lastPage.data.length
					: undefined
		};
	});
}
