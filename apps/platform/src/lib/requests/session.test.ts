import axios, { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
	AuthStore: { accessToken: 'token-a', sessionVersion: 0, fetchNewToken: vi.fn(), logout: vi.fn() }
}));
vi.mock('$lib/store/index.svelte', () => ({ stores: state }));
vi.mock('$app/environment', () => ({ browser: false }));
vi.mock('$env/static/public', () => ({ PUBLIC_API_BASE_URL: 'https://api.example.test' }));
vi.mock('$lib/utils/network', () => ({
	NETWORK_ERR: 'offline',
	setOnline: vi.fn(),
	setOffline: vi.fn()
}));
import server from './index';
beforeEach(() => {
	vi.clearAllMocks();
	state.AuthStore.sessionVersion = 0;
	state.AuthStore.accessToken = 'token-a';
});
it('rejects successful responses belonging to a previous login', async () => {
	let finish!: (response: AxiosResponse) => void;
	let started!: () => void;
	const ready = new Promise<void>((resolve) => {
		started = resolve;
	});
	server.defaults.adapter = (config) =>
		new Promise((resolve) => {
			finish = (response) => resolve({ ...response, config });
			started();
		});
	const pending = server.get('/profile');
	await ready;
	state.AuthStore.sessionVersion++;
	state.AuthStore.accessToken = 'token-b';
	finish({
		data: { uid: 'user-a' },
		status: 200,
		statusText: 'OK',
		headers: new AxiosHeaders()
	} as AxiosResponse);
	await expect(pending).rejects.toSatisfy(axios.isCancel);
});
it('does not refresh or log out a new login because an old request returns 401', async () => {
	let fail!: () => void;
	let started!: () => void;
	const ready = new Promise<void>((resolve) => {
		started = resolve;
	});
	server.defaults.adapter = (config) =>
		new Promise((_resolve, reject) => {
			fail = () =>
				reject(
					new AxiosError('Unauthorized', '401', config, undefined, { status: 401 } as AxiosResponse)
				);
			started();
		});
	const pending = server.get('/profile');
	await ready;
	state.AuthStore.sessionVersion++;
	fail();
	await expect(pending).rejects.toSatisfy(axios.isCancel);
	expect(state.AuthStore.fetchNewToken).not.toHaveBeenCalled();
	expect(state.AuthStore.logout).not.toHaveBeenCalled();
});
