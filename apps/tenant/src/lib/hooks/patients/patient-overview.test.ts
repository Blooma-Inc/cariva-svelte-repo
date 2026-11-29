import { beforeEach, expect, it, vi } from 'vitest';
import { usePatientOverview } from './use-patient-overview';
import { patients } from './fetch-key-factory';
import { appointments } from '$lib/hooks/appointments/fetch-key-factory';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { PERMISSIONS } from '$lib/configs/permissions';
import server from '$lib/requests';
const state = vi.hoisted(() => ({
	actor: 'actor-a',
	branch: 'branch-a',
	tenant: 'tenant-a',
	patient: 'patient-a',
	permissions: [] as string[],
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));
vi.mock('@tanstack/svelte-query', () => ({
	createQuery: (options: () => unknown) => {
		state.options = options();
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
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: state.actor, tenant_uid: state.tenant, branch_uid: state.branch } })).toString('base64url')}.signature`;
			},
			user: {
				branch_assignments: [
					{
						revoked_at: null,
						branch: { uid: 'branch-a', name: 'Main', timezone: 'Africa/Lagos', is_active: true }
					}
				]
			}
		},
		PermissionStore: { can: (permission: string) => state.permissions.includes(permission) }
	}
}));
type Options = {
	enabled: boolean;
	queryKey: readonly unknown[];
	queryFn: (ctx: { signal: AbortSignal }) => Promise<unknown>;
};
function options(kind: 'encounters' | 'appointments' | 'admissions') {
	usePatientOverview(
		() => state.patient,
		() => 'branch-a',
		kind
	);
	return state.options as Options;
}
const ctx = () => ({ signal: new AbortController().signal });
const record = () => ({
	uid: 'row-a',
	tenant_uid: 'tenant-a',
	branch_uid: 'branch-a',
	patient_uid: 'patient-a'
});
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		actor: 'actor-a',
		branch: 'branch-a',
		tenant: 'tenant-a',
		patient: 'patient-a',
		permissions: [
			PERMISSIONS.PATIENTS_READ,
			PERMISSIONS.APPOINTMENTS_READ,
			PERMISSIONS.ENCOUNTERS_READ,
			PERMISSIONS.ADMISSIONS_READ
		]
	});
});
it('requires the matching permission for each independently loaded metric', () => {
	state.permissions = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.APPOINTMENTS_READ];
	expect(options('appointments').enabled).toBe(true);
	expect(options('encounters').enabled).toBe(false);
	expect(options('admissions').enabled).toBe(false);
	state.branch = 'other';
	expect(options('appointments').enabled).toBe(false);
});
it.each(['patient_uid', 'tenant_uid', 'branch_uid'])(
	'rejects mismatched %s before showing overview data',
	async (key) => {
		vi.mocked(server.get).mockResolvedValue({
			data: { data: [{ ...record(), [key]: 'other' }], meta: { total: 1 } }
		});
		await expect(options('encounters').queryFn(ctx())).rejects.toThrow('does not match');
	}
);
it('discards responses when the user or patient changes while loading', async () => {
	const query = options('encounters');
	vi.mocked(server.get).mockImplementation(async () => {
		state.actor = 'other';
		return { data: { data: [record()], meta: { total: 1 } } };
	});
	await expect(query.queryFn(ctx())).rejects.toThrow('does not match');
});
it('looks beyond ongoing bookings to find the next future booked appointment', async () => {
	const now = Date.now();
	vi.mocked(server.get)
		.mockResolvedValueOnce({
			data: {
				data: [{ ...record(), status: 'booked', starts_at: new Date(now - 60000).toISOString() }],
				meta: { total: 2 }
			}
		})
		.mockResolvedValueOnce({
			data: {
				data: [
					{
						...record(),
						uid: 'next',
						status: 'booked',
						starts_at: new Date(now + 3600000).toISOString()
					}
				],
				meta: { total: 2 }
			}
		});
	expect(await options('appointments').queryFn(ctx())).toMatchObject({ uid: 'next' });
	expect(server.get).toHaveBeenLastCalledWith(
		expect.any(String),
		expect.objectContaining({
			params: expect.objectContaining({ patient_uid: 'patient-a', offset: 1, status: 'booked' })
		})
	);
});
it('treats an empty successful admission response as no active admission', async () => {
	vi.mocked(server.get).mockResolvedValue({ data: { data: [], meta: { total: 0 } } });
	expect(await options('admissions').queryFn(ctx())).toBeNull();
	expect(server.get).toHaveBeenCalledWith(
		'/admissions/branch/branch-a',
		expect.objectContaining({
			params: expect.objectContaining({ status: 'admitted', patient_uid: 'patient-a' })
		})
	);
});
it('uses domain cache prefixes so appointment and encounter mutations refresh the overview', () => {
	expect(
		patients.overview('tenant-a', 'branch-a', 'patient-a', 'appointments').keys().slice(0, 3)
	).toEqual(appointments.all('tenant-a', 'branch-a'));
	expect(
		patients.overview('tenant-a', 'branch-a', 'patient-a', 'encounters').keys().slice(0, 3)
	).toEqual(encounters.all('tenant-a', 'branch-a'));
});
