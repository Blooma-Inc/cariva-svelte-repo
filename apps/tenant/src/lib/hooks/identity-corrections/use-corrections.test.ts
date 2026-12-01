import { beforeEach, expect, it, vi } from 'vitest';
import { useCorrections } from './use-corrections';
import server from '$lib/requests';
const state = vi.hoisted(() => ({
	session: 'actor-tenant-a',
	read: true,
	queries: [] as (() => {
		queryKey: readonly unknown[];
		enabled: boolean;
		queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
	})[]
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/store/index.svelte', () => ({ stores: {} }));
vi.mock('$lib/utils/identity-corrections', () => ({
	correctionSession: () => state.session,
	canReadCorrections: () => state.read
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));
vi.mock('@tanstack/svelte-query', () => ({
	createQuery: (options: (typeof state.queries)[number]) => {
		state.queries.push(options);
		return {};
	}
}));
const signal = new AbortController().signal;
beforeEach(() => {
	vi.resetAllMocks();
	state.session = 'actor-tenant-a';
	state.read = true;
	state.queries = [];
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { items: [{ patient_uid: 'patient-a' }], total: 1, offset: 0, limit: 10 } }
	});
});
it('loads all statuses when no status filter is set and scopes keys to actor and patient', async () => {
	let patient = 'patient-a';
	useCorrections(
		() => patient,
		() => ({ offset: 0, limit: 10 })
	);
	const first = state.queries[0]();
	await first.queryFn({ signal });
	expect(server.get).toHaveBeenCalledWith('/patients/patient-a/identity-correction-requests', {
		params: { offset: 0, limit: 10 },
		signal
	});
	const key = first.queryKey;
	state.session = 'actor-tenant-b';
	expect(state.queries[0]().queryKey).not.toEqual(key);
	state.session = 'actor-tenant-a';
	patient = 'patient-b';
	expect(state.queries[0]().queryKey).not.toEqual(key);
});
it('does not call a patient endpoint without a patient ID or read permission', async () => {
	useCorrections(
		() => '',
		() => ({ offset: 0, limit: 10 })
	);
	let options = state.queries[0]();
	expect(options.enabled).toBe(false);
	await expect(options.queryFn({ signal })).rejects.toThrow('access changed');
	state.read = false;
	useCorrections(
		() => 'patient-a',
		() => ({ offset: 0, limit: 10 })
	);
	options = state.queries[1]();
	expect(options.enabled).toBe(false);
	await expect(options.queryFn({ signal })).rejects.toThrow('access changed');
	expect(server.get).not.toHaveBeenCalled();
});
it('rejects another patient response and a late response after a session change', async () => {
	useCorrections(
		() => 'patient-a',
		() => ({ offset: 0, limit: 10 })
	);
	vi.mocked(server.get).mockResolvedValueOnce({
		data: { data: { items: [{ patient_uid: 'other' }] } }
	});
	await expect(state.queries[0]().queryFn({ signal })).rejects.toThrow('access changed');
	const options = state.queries[0]();
	vi.mocked(server.get).mockImplementationOnce(async () => {
		state.session = 'new-actor';
		return { data: { data: { items: [{ patient_uid: 'patient-a' }] } } };
	});
	await expect(options.queryFn({ signal })).rejects.toThrow('access changed');
});
