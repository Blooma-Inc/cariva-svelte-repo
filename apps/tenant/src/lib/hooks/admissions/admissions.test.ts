import { beforeEach, expect, it, vi } from 'vitest';
import server from '$lib/requests';
import { patients } from '$lib/hooks/patients/fetch-key-factory';
import { admissions } from './fetch-key-factory';
import { refreshAdmissionViews } from './refresh-admission-views';
import { useAdmissions, useBedOccupant } from './use-admissions';

const state = vi.hoisted(() => ({ allowed: true, session: 'session-a', options: null as unknown }));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn() } }));
vi.mock('$lib/store/index.svelte', () => ({ stores: {} }));
vi.mock('@tanstack/svelte-query', () => ({
	createQuery: (options: () => unknown) => {
		state.options = options();
		return {};
	}
}));
vi.mock('$lib/utils/admissions', async (original) => ({
	...(await original<typeof import('$lib/utils/admissions')>()),
	admissionSession: () => state.session,
	canAccessAdmissions: () => state.allowed
}));
type Options = {
	enabled: boolean;
	queryKey: readonly unknown[];
	queryFn: (ctx: { signal: AbortSignal }) => Promise<{ data: AdmissionItem[] }>;
};
const scope = { tenantUid: 'tenant-a', branchUid: 'branch-a' };
function options(params: Partial<AdmissionQueryParams> = {}) {
	useAdmissions(
		() => scope,
		() => ({ limit: 10, offset: 0, ...params })
	);
	return state.options as Options;
}
const ctx = () => ({ signal: new AbortController().signal });
const row = {
	uid: '8186b124-f8f4-41df-90c8-000000000009',
	tenant_uid: 'tenant-a',
	branch_uid: 'branch-a',
	patient_uid: 'patient-a',
	encounter_uid: 'stay-a',
	encounter_no: 'ENC/2026/000140',
	admission_no: 'ADM/2026/0010',
	status: 'admitted',
	source: 'outpatient',
	reason_for_admission: null,
	admitted_at: '2026-12-26T10:20:00Z',
	attending_uid: null,
	discharged_at: null,
	discharged_by_uid: null,
	discharge_disposition: null
};
const reply = (data: unknown[]) =>
	vi.mocked(server.get).mockResolvedValue({ data: { data, meta: { total: data.length } } });
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, { allowed: true, session: 'session-a' });
});

it('asks for nothing without access', async () => {
	state.allowed = false;
	expect(options().enabled).toBe(false);
	await expect(options().queryFn(ctx())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
});
it('sends the filters and keeps statuses, sources and actions this app does not know', async () => {
	reply([{ ...row, status: 'on_leave', source: 'ambulance', allowed_actions: ['move_ward'] }]);
	const { data } = await options({ has_bed: false, ward_uid: 'ward-a' }).queryFn(ctx());
	expect(data[0]).toMatchObject({ status: 'on_leave', allowed_actions: ['move_ward'] });
	expect(server.get).toHaveBeenCalledWith(
		'/admissions/branch/branch-a',
		expect.objectContaining({
			params: { limit: 10, offset: 0, has_bed: false, ward_uid: 'ward-a' }
		})
	);
});
it.each([{ tenant_uid: 'tenant-b' }, { branch_uid: 'branch-b' }, { patient_uid: 'patient-b' }])(
	'rejects rows from another scope: %o',
	async (change) => {
		reply([{ ...row, ...change }]);
		await expect(options({ patient_uid: 'patient-a' }).queryFn(ctx())).rejects.toThrow(
			'do not match'
		);
	}
);
it('discards rows when the session changes while loading', async () => {
	const query = options();
	vi.mocked(server.get).mockImplementation(async () => {
		state.session = 'session-b';
		return { data: { data: [row], meta: { total: 1 } } };
	});
	await expect(query.queryFn(ctx())).rejects.toThrow('do not match');
});
it('refreshes admissions, the patient overview, visits, wards and beds together', async () => {
	const client = { invalidateQueries: vi.fn().mockResolvedValue(undefined) };
	await refreshAdmissionViews(client, scope);
	const keys = client.invalidateQueries.mock.calls.map(([call]) => call.queryKey);
	expect(keys).toEqual([
		admissions.all('tenant-a', 'branch-a'),
		['/encounters/branch/:branch_uid', 'tenant-a', 'branch-a'],
		['/facility/branch/:branch_uid/overview', 'branch-a'],
		['/facility/branch/:branch_uid/beds', 'branch-a']
	]);
	expect(
		patients.overview('tenant-a', 'branch-a', 'patient-a', 'admissions').keys().slice(0, 3)
	).toEqual(keys[0]);
});
it('finds who is in a bed across pages and says when nobody is', async () => {
	const place = (bed_uid: string) => ({
		assignment_uid: row.uid,
		bed_uid,
		bed_label: 'Bed 4',
		ward_uid: row.uid,
		ward_name: 'Male ward',
		assigned_at: '2026-12-26T10:30:00Z'
	});
	const bed = '8186b124-f8f4-41df-90c8-000000000008';
	useBedOccupant(
		() => scope,
		() => ({ uid: bed, ward_uid: 'ward-a' }),
		() => true
	);
	const query = state.options as unknown as {
		queryFn: (ctx: { signal: AbortSignal }) => Promise<AdmissionItem | null>;
	};
	vi.mocked(server.get)
		.mockResolvedValueOnce({
			data: { data: [{ ...row, current_bed: place(row.uid) }], meta: { total: 2 } }
		})
		.mockResolvedValueOnce({
			data: {
				data: [{ ...row, encounter_no: 'ENC-2', current_bed: place(bed) }],
				meta: { total: 2 }
			}
		});
	await expect(query.queryFn(ctx())).resolves.toMatchObject({ encounter_no: 'ENC-2' });
	expect(server.get).toHaveBeenLastCalledWith(
		'/admissions/branch/branch-a',
		expect.objectContaining({
			params: { status: 'admitted', ward_uid: 'ward-a', limit: 100, offset: 1 }
		})
	);
	reply([]);
	await expect(query.queryFn(ctx())).resolves.toBeNull();
});
