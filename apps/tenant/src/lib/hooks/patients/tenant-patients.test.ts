import { beforeEach, expect, it, vi } from 'vitest';
import { useFetchTenantPatients } from './use-fetch-tenant-patients';
import { patients } from './fetch-key-factory';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
const state = vi.hoisted(() => ({
	tenant: 'tenant-a',
	actor: 'actor-a',
	allowed: true,
	queries: [] as (() => {
		queryKey: readonly unknown[];
		enabled: boolean;
		queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
	})[]
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));
vi.mock('@tanstack/svelte-query', () => ({
	createQuery: (options: (typeof state.queries)[number]) => {
		state.queries.push(options);
		return {};
	}
}));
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
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: state.actor, tenant_uid: state.tenant } })).toString('base64url')}.signature`;
			}
		},
		PermissionStore: {
			can: (permission: string) => state.allowed && permission === PERMISSIONS.PATIENTS_READ
		}
	}
}));
const params = (): PatientSearchParams => ({
	q: '',
	limit: 10,
	offset: 0,
	first_name: null,
	last_name: null,
	other_name: null,
	gender: null,
	date_of_birth: null,
	patient_no: null,
	imported_patient_no: null,
	nin: null
});
beforeEach(() => {
	vi.resetAllMocks();
	state.queries = [];
	state.allowed = true;
	state.tenant = 'tenant-a';
	state.actor = 'actor-a';
});
it('gives search, pagination, tenant and actor distinct cache identities', () => {
	const input = params();
	useFetchTenantPatients(input);
	const first = state.queries[0]().queryKey;
	input.offset = 10;
	expect(state.queries[0]().queryKey).not.toEqual(first);
	input.offset = 0;
	input.q = 'Amara';
	expect(state.queries[0]().queryKey).not.toEqual(first);
	input.q = '';
	state.actor = 'actor-b';
	expect(state.queries[0]().queryKey).not.toEqual(first);
	state.actor = 'actor-a';
	state.tenant = 'tenant-b';
	expect(state.queries[0]().queryKey).not.toEqual(first);
	expect(patients.getTenantPatients(input, 'tenant-b').keys().slice(0, 2)).toEqual(
		patients.all('tenant-b')
	);
});
it('does not fetch without patient read permission', () => {
	state.allowed = false;
	useFetchTenantPatients(params());
	expect(state.queries[0]().enabled).toBe(false);
});
it('rejects responses for another tenant and invalidates an in-flight session', async () => {
	useFetchTenantPatients(params());
	const query = state.queries[0]();
	vi.mocked(server.get).mockResolvedValue({
		data: { data: [{ tenant_uid: 'other', patient_uid: 'patient', patient: { uid: 'patient' } }] }
	});
	await expect(query.queryFn({ signal: new AbortController().signal })).rejects.toThrow(
		'current tenant'
	);
	state.actor = 'actor-b';
	await expect(query.queryFn({ signal: new AbortController().signal })).rejects.toThrow(
		'session changed'
	);
	expect(server.get).toHaveBeenCalledTimes(1);
});
