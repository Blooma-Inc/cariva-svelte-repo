import { beforeEach, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '$lib/configs/permissions';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { recordVitals } from '$lib/requests/vitals';
import { vitalsSession } from '$lib/utils/vitals';
import { vitals } from './fetch-key-factory';
import { useVitalsRead } from './use-vitals';
import { usePatientVitals } from './use-patient-vitals';
import { patientVitalsTimezone } from '$lib/utils/patient-vitals';

const state = vi.hoisted(() => ({
	actor: 'actor-a',
	version: 0,
	tenant: 'tenant-a',
	branch: 'branch-a',
	permissions: [] as string[],
	scope: {} as VitalsScope,
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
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
			get sessionKey() {
				return JSON.stringify([state.actor, state.version]);
			},
			get accessToken() {
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: state.actor, tenant_uid: state.tenant, branch_uid: state.branch } })).toString('base64url')}.signature`;
			},
			user: {
				branch_assignments: [
					{ revoked_at: null, branch: { uid: 'branch-a', name: 'Main', is_active: true } }
				]
			}
		},
		PermissionStore: { can: (permission: string) => state.permissions.includes(permission) }
	}
}));

type Options = {
	enabled: boolean;
	staleTime: number;
	queryKey: readonly unknown[];
	queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
};
const signal = () => ({ signal: new AbortController().signal });
const reading = () => ({
	uid: 'reading-a',
	tenant_uid: 'tenant-a',
	branch_uid: 'branch-a',
	encounter_uid: 'encounter-a',
	patient_uid: 'patient-a',
	measurements: { temperature_c: '37.25' }
});
function options(kind: keyof VitalsReadResults = 'list') {
	useVitalsRead(
		() => state.scope,
		kind,
		() => ({ limit: 10, offset: 0 })
	);
	return state.options as Options;
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		actor: 'actor-a',
		version: 0,
		tenant: 'tenant-a',
		branch: 'branch-a',
		permissions: [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.VITALS_READ, PERMISSIONS.VITALS_CREATE],
		scope: {
			tenantUid: 'tenant-a',
			branchUid: 'branch-a',
			encounterUid: 'encounter-a',
			patientUid: 'patient-a'
		}
	});
});

it('separates read access from eligibility and performer access', () => {
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.VITALS_CREATE];
	expect(options().enabled).toBe(false);
	expect(options('eligibility').enabled).toBe(true);
	expect(options('performers').enabled).toBe(true);
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.VITALS_READ];
	expect(options().enabled).toBe(true);
	expect(options('eligibility').enabled).toBe(false);
	expect(options('performers').enabled).toBe(false);
});
it('does not request data without encounter permission or matching branch context', async () => {
	state.permissions = [PERMISSIONS.VITALS_READ];
	await expect(options().queryFn(signal())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
	state.permissions.push(PERMISSIONS.ENCOUNTERS_READ);
	state.branch = 'other';
	expect(options().enabled).toBe(false);
});
it.each(['tenant_uid', 'branch_uid', 'encounter_uid', 'patient_uid'])(
	'rejects a list with mismatched %s',
	async (key) => {
		vi.mocked(server.get).mockResolvedValue({ data: { data: [{ ...reading(), [key]: 'other' }] } });
		await expect(options().queryFn(signal())).rejects.toThrow('does not match');
	}
);
it.each(['actor', 'version', 'scope', 'permissions'])(
	'discards a pending read after %s changes',
	async (key) => {
		const query = options();
		vi.mocked(server.get).mockImplementation(async () => {
			if (key === 'actor') state.actor = 'actor-b';
			if (key === 'version') state.version++;
			if (key === 'scope') state.scope.encounterUid = 'encounter-b';
			if (key === 'permissions') state.permissions = [];
			return { data: { data: [reading()] } };
		});
		await expect(query.queryFn(signal())).rejects.toThrow('does not match');
	}
);
it('accepts an empty successful list and forwards cancellation', async () => {
	vi.mocked(server.get).mockResolvedValue({ data: { data: [], meta: { total: 0 } } });
	const context = signal();
	await expect(options().queryFn(context)).resolves.toMatchObject({ data: [] });
	expect(server.get).toHaveBeenCalledWith('/encounters/branch/branch-a/encounter-a/vitals', {
		params: { limit: 10, offset: 0 },
		signal: context.signal
	});
});
it('uses scoped factory keys and caches lists/options while refreshing eligibility', () => {
	const first = options();
	expect(first.staleTime).toBe(30_000);
	expect(options('performers').staleTime).toBe(30_000);
	expect(options('eligibility').staleTime).toBe(0);
	state.version++;
	expect(options().queryKey).not.toEqual(first.queryKey);
	expect(vitals.all(state.scope)).not.toEqual(vitals.all({ ...state.scope, patientUid: 'other' }));
	expect(vitals.read(state.scope, 'list', { offset: 0 }).keys('a')).not.toEqual(
		vitals.read(state.scope, 'list', { offset: 10 }).keys('a')
	);
});
const retryKey = '66cd3cf5-969f-49d3-ae97-4d62ede9d09e';
const payload = { measured_at: '2026-12-01T10:00:00+01:00', temperature_c: '37.25' };
it('supports create-only recording and reuses the supplied retry key after a lost response', async () => {
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.VITALS_CREATE];
	const session = vitalsSession(stores);
	vi.mocked(server.post)
		.mockRejectedValueOnce(new Error('Lost response'))
		.mockResolvedValueOnce({ data: { data: reading() } });
	await expect(recordVitals(state.scope, payload, retryKey, session)).rejects.toThrow(
		'Lost response'
	);
	await expect(recordVitals(state.scope, payload, retryKey, session)).resolves.toMatchObject({
		data: reading()
	});
	expect(server.post).toHaveBeenNthCalledWith(
		1,
		'/encounters/branch/branch-a/encounter-a/vitals',
		payload,
		{ headers: { 'Idempotency-Key': retryKey } }
	);
	expect(vi.mocked(server.post).mock.calls[1]).toEqual(vi.mocked(server.post).mock.calls[0]);
	expect(server.get).not.toHaveBeenCalled();
});
it('blocks writes with a stale session, missing grant or invalid retry key before sending', async () => {
	const session = vitalsSession(stores);
	state.version++;
	await expect(recordVitals(state.scope, payload, retryKey, session)).rejects.toThrow('access');
	await expect(
		recordVitals(state.scope, payload, 'invalid', vitalsSession(stores))
	).rejects.toThrow('retry key');
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.VITALS_READ];
	await expect(recordVitals(state.scope, payload, retryKey, vitalsSession(stores))).rejects.toThrow(
		'access'
	);
	expect(server.post).not.toHaveBeenCalled();
});
it('rejects a receipt for another encounter', async () => {
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { ...reading(), encounter_uid: 'other' } }
	});
	await expect(recordVitals(state.scope, payload, retryKey, vitalsSession(stores))).rejects.toThrow(
		'does not match'
	);
});

const historyGrants = [
	PERMISSIONS.PATIENTS_READ,
	PERMISSIONS.ENCOUNTERS_READ,
	PERMISSIONS.VITALS_READ,
	PERMISSIONS.VITALS_READ_TENANT_HISTORY
];
const historyScope = () => ({
	tenantUid: state.scope.tenantUid,
	patientUid: state.scope.patientUid,
	linkUid: 'link-a'
});
const historyReading = () => ({
	...reading(),
	patient_tenant_link_uid: 'link-a',
	branch: { uid: 'branch-a', name: 'Main', timezone: 'Africa/Lagos' }
});
function historyOptions(params: PatientVitalsParams = { limit: 10, offset: 0 }) {
	usePatientVitals(historyScope, () => params);
	return state.options as Options;
}
it.each(historyGrants)('requires history grant %s independently', async (missing) => {
	state.permissions = historyGrants.filter((grant) => grant !== missing);
	const query = historyOptions();
	expect(query.enabled).toBe(false);
	await expect(query.queryFn(signal())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
});
it('reads tenant history without branch assignment or management and forwards pagination/cancellation', async () => {
	state.permissions = historyGrants;
	state.branch = '';
	const row = {
		...historyReading(),
		branch_uid: 'branch-b',
		branch: { uid: 'branch-b', name: 'Other branch', timezone: null }
	};
	vi.mocked(server.get).mockResolvedValue({ data: { data: [row], meta: { total: 1 } } });
	const context = signal();
	const query = historyOptions();
	expect(query.enabled).toBe(true);
	await expect(query.queryFn(context)).resolves.toMatchObject({ data: [row] });
	expect(server.get).toHaveBeenCalledWith('/patients/patient-a/vitals', {
		params: { limit: 10, offset: 0 },
		signal: context.signal
	});
	expect(patientVitalsTimezone(row as PatientVitalsItem)).toBe('UTC');
});
it.each(['tenant_uid', 'patient_uid', 'patient_tenant_link_uid', 'branch'])(
	'rejects mismatched history %s',
	async (key) => {
		state.permissions = historyGrants;
		vi.mocked(server.get).mockResolvedValue({
			data: {
				data: [{ ...historyReading(), [key]: key === 'branch' ? { uid: 'other' } : 'other' }]
			}
		});
		await expect(historyOptions().queryFn(signal())).rejects.toThrow('does not match');
	}
);
it.each(['actor', 'version', 'tenant', 'patient', 'permissions'])(
	'rejects pending history after %s changes',
	async (key) => {
		state.permissions = historyGrants;
		const query = historyOptions();
		vi.mocked(server.get).mockImplementation(async () => {
			if (key === 'actor') state.actor = 'other';
			if (key === 'version') state.version++;
			if (key === 'tenant') state.tenant = 'other';
			if (key === 'patient') state.scope.patientUid = 'other';
			if (key === 'permissions') state.permissions = historyGrants.slice(1);
			return { data: { data: [historyReading()] } };
		});
		await expect(query.queryFn(signal())).rejects.toThrow('does not match');
	}
);
it('accepts empty history and rejects a row outside an explicit branch filter', async () => {
	state.permissions = historyGrants;
	vi.mocked(server.get).mockResolvedValueOnce({ data: { data: [], meta: { total: 0 } } });
	await expect(historyOptions().queryFn(signal())).resolves.toMatchObject({ data: [] });
	vi.mocked(server.get).mockResolvedValueOnce({ data: { data: [historyReading()] } });
	await expect(
		historyOptions({ limit: 10, offset: 0, branch_uid: 'branch-b' }).queryFn(signal())
	).rejects.toThrow('does not match');
});
it('isolates history cache by tenant, patient link, filters and viewer access', () => {
	state.permissions = historyGrants;
	const first = historyOptions();
	expect(first.staleTime).toBe(30_000);
	expect(historyOptions({ limit: 10, offset: 10 }).queryKey).not.toEqual(first.queryKey);
	expect(historyOptions({ limit: 10, offset: 0, branch_uid: 'branch-b' }).queryKey).not.toEqual(
		first.queryKey
	);
	state.permissions = historyGrants.slice(1);
	expect(historyOptions().queryKey).not.toEqual(first.queryKey);
	expect(vitals.patientAll('other', 'patient-a')).not.toEqual(
		vitals.patientAll('tenant-a', 'patient-a')
	);
	expect(
		vitals
			.patient({ ...historyScope(), linkUid: 'other' }, { limit: 10, offset: 0 })
			.keys('session')
	).not.toEqual(vitals.patient(historyScope(), { limit: 10, offset: 0 }).keys('session'));
});
