import { beforeEach, expect, it, vi } from 'vitest';
import { useSelectPages } from './use-select-pages';
import server from '$lib/requests';
const state = vi.hoisted(() => ({
	actor: 'actor-a',
	tenant: 'tenant-a',
	branch: 'branch-a',
	search: '',
	allowed: true,
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: {
			currentTenant: {
				get uid() {
					return state.tenant;
				}
			}
		},
		AuthStore: {
			get accessToken() {
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: state.actor, tenant_uid: state.tenant, branch_uid: state.branch } })).toString('base64url')}.signature`;
			}
		}
	}
}));
vi.mock('@tanstack/svelte-query', () => ({
	createInfiniteQuery: (options: () => unknown) => {
		state.options = options();
		return {};
	}
}));
type Item = { uid: string; tenant_uid: string };
type Page = { data: Item[]; meta: { total: number } };
type Options = {
	enabled: boolean;
	queryKey: unknown[];
	queryFn: (ctx: { signal: AbortSignal; pageParam: number }) => Promise<unknown>;
	getNextPageParam: (page: Page, pages: Page[], offset: number) => number | undefined;
	select: (data: { pages: Page[]; pageParams: number[] }) => { pages: Page[] };
};
function options() {
	useSelectPages<Item>(
		() => ({
			path: '/options',
			params: { q: state.search, limit: 10, offset: 0 },
			keys: () => ['/options']
		}),
		() => state.allowed
	);
	return state.options as Options;
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		actor: 'actor-a',
		tenant: 'tenant-a',
		branch: 'branch-a',
		search: '',
		allowed: true
	});
	vi.mocked(server.get).mockResolvedValue({
		data: { data: [{ uid: 'a', tenant_uid: 'tenant-a' }], meta: { total: 11 } }
	});
});
it('separates cache entries by search, tenant and actor and respects permissions', () => {
	const key = options().queryKey;
	state.search = 'Ada';
	expect(options().queryKey).not.toEqual(key);
	state.search = '';
	state.actor = 'actor-b';
	expect(options().queryKey).not.toEqual(key);
	state.actor = 'actor-a';
	state.tenant = 'tenant-b';
	expect(options().queryKey).not.toEqual(key);
	state.allowed = false;
	expect(options().enabled).toBe(false);
});
it('fetches requested offsets and stops at the real total or an empty page', async () => {
	const query = options();
	await query.queryFn({ signal: new AbortController().signal, pageParam: 10 });
	expect(server.get).toHaveBeenCalledWith(
		'/options',
		expect.objectContaining({ params: { q: '', limit: 10, offset: 10 } })
	);
	expect(
		query.getNextPageParam(
			{ data: [{ uid: 'a', tenant_uid: 'tenant-a' }], meta: { total: 11 } },
			[],
			10
		)
	).toBeUndefined();
	expect(
		query.getNextPageParam(
			{ data: [{ uid: 'a', tenant_uid: 'tenant-a' }], meta: { total: 11 } },
			[],
			0
		)
	).toBe(1);
	expect(query.getNextPageParam({ data: [], meta: { total: 11 } }, [], 0)).toBeUndefined();
});
it.each(['search', 'actor', 'branch', 'allowed'] as const)(
	'rejects stale pages after %s changes during a request',
	async (field) => {
		const query = options();
		vi.mocked(server.get).mockImplementation(async () => {
			if (field === 'allowed') state.allowed = false;
			else state[field] = 'changed';
			return { data: { data: [], meta: { total: 0 } } };
		});
		await expect(
			query.queryFn({ signal: new AbortController().signal, pageParam: 0 })
		).rejects.toThrow('selection context');
	}
);
it('rejects foreign tenant options and deduplicates overlapping page results for display', async () => {
	const query = options();
	vi.mocked(server.get).mockResolvedValue({
		data: { data: [{ uid: 'a', tenant_uid: 'other' }], meta: { total: 1 } }
	});
	await expect(
		query.queryFn({ signal: new AbortController().signal, pageParam: 0 })
	).rejects.toThrow('selection context');
	const item = { uid: 'a', tenant_uid: 'tenant-a' };
	expect(
		query
			.select({
				pages: [
					{ data: [item], meta: { total: 2 } },
					{ data: [item, { ...item, uid: 'b' }], meta: { total: 2 } }
				],
				pageParams: [0, 1]
			})
			.pages.flatMap((page) => page.data)
			.map((item) => item.uid)
	).toEqual(['a', 'b']);
});
