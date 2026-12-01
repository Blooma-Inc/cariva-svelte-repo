import { beforeEach, expect, it, vi } from 'vitest';
import { useTenantCorrections } from './use-tenant-corrections';
import { corrections } from './fetch-key-factory';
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
const patientUid = '11111111-1111-4111-8111-111111111111';
const summary = {
	uid: '22222222-2222-4222-8222-222222222222',
	patient_uid: patientUid,
	status: 'pending',
	origin: 'tenant',
	created_at: '2026-11-30T10:00:00Z',
	decided_at: null,
	patient: { uid: patientUid, display_name: 'Test Patient', patient_no: 'CAR-001' },
	changed_fields: ['first_name', 'nin'],
	decision_reason: null,
	submitted_by: null,
	allowed_actions: ['view']
};

beforeEach(() => {
	vi.resetAllMocks();
	state.session = 'actor-tenant-a';
	state.read = true;
	state.queries = [];
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { items: [summary], total: 1, offset: 0, limit: 20 } }
	});
});
it('uses the tenant collection without requiring an individual patient', async () => {
	useTenantCorrections(() => ({ offset: 0, limit: 20 }));
	const options = state.queries[0]();
	expect(options.enabled).toBe(true);
	await options.queryFn({ signal });
	expect(server.get).toHaveBeenCalledWith('/patients/identity-correction-requests', {
		params: { offset: 0, limit: 20 },
		signal
	});
	const key = options.queryKey;
	state.session = 'actor-tenant-b';
	expect(state.queries[0]().queryKey).not.toEqual(key);
	expect(key.slice(0, 2)).toEqual(corrections.root('actor-tenant-a'));
	expect(
		corrections.list('actor-tenant-a', patientUid, { offset: 0, limit: 20 }).keys().slice(0, 2)
	).toEqual(corrections.root('actor-tenant-a'));
});
it('rejects revoked access, including late responses, and disables invalid filters', async () => {
	useTenantCorrections(() => ({ offset: 0, limit: 20 }));
	state.read = false;
	const blocked = state.queries[0]();
	expect(blocked.enabled).toBe(false);
	await expect(blocked.queryFn({ signal })).rejects.toThrow('access changed');
	expect(server.get).not.toHaveBeenCalled();
	state.read = true;
	const options = state.queries[0]();
	vi.mocked(server.get).mockImplementationOnce(async () => {
		state.session = 'another-tenant';
		return { data: { data: {} } };
	});
	await expect(options.queryFn({ signal })).rejects.toThrow('access changed');
	useTenantCorrections(() => ({ patient_uid: 'invalid', offset: 0, limit: 20 }));
	expect(state.queries[1]().enabled).toBe(false);
});
it('rejects rows outside the patient or status filter', async () => {
	useTenantCorrections(() => ({ patient_uid: summary.uid, offset: 0, limit: 20 }));
	await expect(state.queries[0]().queryFn({ signal })).rejects.toThrow('scope changed');
	useTenantCorrections(() => ({ status: 'approved', offset: 0, limit: 20 }));
	await expect(state.queries[1]().queryFn({ signal })).rejects.toThrow('scope changed');
});
