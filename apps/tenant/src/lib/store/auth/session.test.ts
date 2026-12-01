import { beforeEach, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { QueryClient } from '@tanstack/svelte-query';
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/configs/routes.svelte', () => ({
	default: { LOGIN: { resolve: () => '/auth/login' } }
}));
vi.mock('@cariva/ui/components/toast/index.js', () => ({
	toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}));
vi.mock('$lib/requests/auth', () => ({
	getCurrentUser: vi.fn(),
	getNewAccessToken: vi.fn(),
	postLogin: vi.fn(),
	postLogout: vi.fn(),
	postLogoutAll: vi.fn(),
	postVerify2FATOTP: vi.fn(),
	getSetup2FA: vi.fn(),
	postEnable2FA: vi.fn(),
	postVerifyEmail: vi.fn(),
	postResendEmailVerification: vi.fn(),
	postResetPwd: vi.fn(),
	postForgotPwd: vi.fn()
}));
vi.mock('$lib/requests/user', () => ({ patchUpdateUser: vi.fn() }));
vi.mock('store2', () => ({
	default: {
		namespace: () => ({
			local: { get: (_key: string, fallback: unknown) => fallback, set: vi.fn() }
		})
	}
}));
vi.mock('jose', () => ({
	decodeJwt: () => ({ user: { uid: 'actor', tenant_uid: 'tenant', role: null, scope: 'platform' } })
}));
import { getCurrentUser, getNewAccessToken, postLogout, postLogoutAll } from '$lib/requests/auth';
import type { RootStore } from '../index.svelte';
import AuthStore from './index.svelte';

function setup() {
	const root = {
		AppStore: { toggleModals: vi.fn(), currentTenant: { uid: 'tenant-a' } },
		PermissionStore: { clear: vi.fn() }
	};
	const store = new AuthStore(root as unknown as RootStore);
	const client = new QueryClient();
	store.queryClient = client;
	store.accessToken = 'token-a';
	store.user = { uid: 'user-a', first_name: 'Previous' };
	client.setQueryData(['/profile'], { uid: 'user-a' });
	return { store, root, client };
}
const response = {
	data: { result: 'success', access_token: 'token-b' },
	meta: null,
	message: '',
	status: 'success'
};
beforeEach(() => vi.resetAllMocks());

it.each(['logout', 'logoutAll'] as const)(
	'clears the cache and account state on %s even if the request fails',
	async (method) => {
		vi.mocked(postLogout).mockRejectedValue(new Error('Offline'));
		vi.mocked(postLogoutAll).mockRejectedValue(new Error('Offline'));
		const { store, root, client } = setup();
		await store[method]();
		expect(client.getQueryCache().getAll()).toHaveLength(0);
		expect(store.user).toEqual({});
		expect(store.accessToken).toBe('');
		expect(root.PermissionStore.clear).toHaveBeenCalled();
		expect(root.AppStore.toggleModals).toHaveBeenCalledWith({});
		expect(store.sessionVersion).toBe(1);
	}
);
it('discards previous cache entries before loading a newly authenticated profile', async () => {
	const { store, client } = setup();
	const previous = store.sessionKey;
	vi.mocked(getCurrentUser).mockResolvedValue({
		data: { data: { uid: 'user-b', first_name: 'New' } }
	} as never);
	await store.grantAccess(response as never);
	expect(store.user.uid).toBe('user-b');
	expect(store.sessionKey).not.toBe(previous);
	expect(client.getQueryCache().getAll()).toHaveLength(0);
});
it('cancels in-flight cached requests when clearing the session', async () => {
	const { store, client } = setup();
	let requestSignal: AbortSignal | undefined;
	const pending = client.fetchQuery({
		queryKey: ['pending'],
		queryFn: ({ signal }) => {
			requestSignal = signal;
			return new Promise(() => {});
		}
	});
	const rejected = expect(pending).rejects.toThrow();
	store.clearSession();
	await rejected;
	expect(requestSignal?.aborted).toBe(true);
	expect(client.getQueryCache().getAll()).toHaveLength(0);
});
it('rejects a late profile response after the session has been cleared', async () => {
	const { store } = setup();
	let finish!: (value: never) => void;
	vi.mocked(getCurrentUser).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const callback = vi.fn();
	const pending = store.grantAccess(response as never, callback);
	store.clearSession();
	finish({ data: { data: { uid: 'user-a' } } } as never);
	await expect(pending).rejects.toThrow('Session changed');
	expect(store.user).toEqual({});
	expect(callback).not.toHaveBeenCalled();
});
it('does not restore a token from an old refresh after logout', async () => {
	const { store } = setup();
	let finish!: (value: never) => void;
	vi.mocked(getNewAccessToken).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const pending = store.fetchNewToken();
	store.clearSession();
	finish({ data: { data: { access_token: 'stale-token' } } } as never);
	await expect(pending).rejects.toThrow('Session changed');
	expect(store.accessToken).toBe('');
	expect(store.refreshPromise).toBeNull();
});

it('does not clear or redirect a new login when an older bootstrap finishes', async () => {
	const { store } = setup();
	let finish!: (value: never) => void;
	vi.mocked(getNewAccessToken).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const pending = Promise.allSettled([store.bootstrap()]);
	store.clearSession();
	store.accessToken = 'token-b';
	store.user = { uid: 'user-b' };
	finish({ data: { data: { access_token: 'token-a' } } } as never);
	await pending;
	expect(store.user.uid).toBe('user-b');
	expect(store.accessToken).toBe('token-b');
	expect(goto).not.toHaveBeenCalled();
});

it.each(['logout', 'logoutAll'] as const)(
	'does not clear a newer login when an older %s finishes',
	async (method) => {
		const { store } = setup();
		let finish!: (value: never) => void;
		vi.mocked(method === 'logout' ? postLogout : postLogoutAll).mockImplementation(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				})
		);
		const pending = store[method]();
		store.clearSession();
		store.accessToken = 'token-b';
		store.user = { uid: 'user-b' };
		finish({} as never);
		await pending;
		expect(store.user.uid).toBe('user-b');
		expect(store.accessToken).toBe('token-b');
		expect(goto).not.toHaveBeenCalled();
	}
);
