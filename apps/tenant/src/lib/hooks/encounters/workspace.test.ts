import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDate } from '@internationalized/date';
import { useEncounterRead } from './use-encounter-workspace';
import { encounters } from './fetch-key-factory';
import { canPerformEncounter, encounterDayBounds } from '$lib/utils/encounter-workspace';
import { PERMISSIONS } from '$lib/configs/permissions';
import type { RootStore } from '$lib/store/index.svelte';
import server from '$lib/requests';
import EncounterStore from '$lib/store/encounter/index.svelte';
import { postEncounter } from '$lib/requests/encounter';
const state = vi.hoisted(() => ({
	tenant: 'tenant-a',
	branch: 'branch-a',
	actor: 'actor-a',
	permissions: [] as string[],
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock('$lib/requests/encounter', () => ({ postEncounter: vi.fn() }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({ toast: { success: vi.fn() } }));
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
						branch: { uid: 'branch-a', name: 'Main', is_active: true, timezone: 'Africa/Lagos' }
					}
				]
			}
		},
		PermissionStore: { can: (permission: string) => state.permissions.includes(permission) }
	}
}));
import { stores } from '$lib/store/index.svelte';
type Options = {
	enabled: boolean;
	queryKey: readonly unknown[];
	queryFn: (ctx: { signal: AbortSignal }) => Promise<unknown>;
};
const signal = () => ({ signal: new AbortController().signal });
const item = () =>
	({
		uid: 'encounter-a',
		tenant_uid: 'tenant-a',
		branch_uid: 'branch-a',
		patient_uid: 'patient-a',
		status: 'in_progress',
		allowed_actions: ['assign_practitioner', 'complete', 'discontinue']
	}) as EncounterItem;
const options = (kind: Parameters<typeof encounters.workspace>[2] = 'list') => {
	useEncounterRead(
		() => 'branch-a',
		kind,
		() => ({ limit: 10, offset: 0 }),
		() => 'encounter-a'
	);
	return state.options as Options;
};
beforeEach(() => {
	vi.resetAllMocks();
	state.tenant = 'tenant-a';
	state.branch = 'branch-a';
	state.actor = 'actor-a';
	state.permissions = [
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.ENCOUNTERS_CREATE,
		PERMISSIONS.ENCOUNTERS_UPDATE,
		PERMISSIONS.ENCOUNTERS_CLOSE
	];
	vi.mocked(server.get).mockResolvedValue({ data: { data: item() } });
	vi.mocked(server.patch).mockResolvedValue({ data: {} });
});
describe('encounter read scope and cache keys', () => {
	it('tags option pages with the request params so callers can reject stale search pages', async () => {
		vi.mocked(server.get).mockResolvedValue({ data: { data: [] } });
		expect(await options('practitioners').queryFn(signal())).toMatchObject({
			requestParams: { limit: 10, offset: 0 }
		});
	});
	it('requires encounter read, with an additional update gate for practitioner options', () => {
		state.permissions = [PERMISSIONS.ENCOUNTERS_READ];
		expect(options().enabled).toBe(true);
		expect(options('practitioners').enabled).toBe(false);
		state.permissions = [];
		expect(options().enabled).toBe(false);
		state.branch = 'branch-b';
		expect(options().enabled).toBe(false);
	});
	it('isolates filters, pages, tenant, branch and viewer in keys', () => {
		const key = encounters.workspace('tenant-a', 'branch-a', 'list', { offset: 0 }).keys();
		expect(encounters.workspace('tenant-a', 'branch-a', 'list', { offset: 10 }).keys()).not.toEqual(
			key
		);
		expect(encounters.workspace('tenant-b', 'branch-a', 'list', { offset: 0 }).keys()).not.toEqual(
			key
		);
		expect(encounters.workspace('tenant-a', 'branch-b', 'list', { offset: 0 }).keys()).not.toEqual(
			key
		);
		const viewer = options().queryKey;
		state.actor = 'actor-b';
		expect(options().queryKey).not.toEqual(viewer);
	});
	it.each(['list', 'detail', 'history', 'practitioner-history'] as const)(
		'rejects foreign records from %s',
		async (kind) => {
			vi.mocked(server.get).mockResolvedValue({
				data: {
					data:
						kind === 'detail'
							? { ...item(), branch_uid: 'branch-b' }
							: [{ ...item(), branch_uid: 'branch-b' }]
				}
			});
			await expect(options(kind).queryFn(signal())).rejects.toThrow('branch session');
		}
	);
	it('rejects an unexpected detail UID and history belonging to another encounter', async () => {
		vi.mocked(server.get).mockResolvedValue({ data: { data: { ...item(), uid: 'other' } } });
		await expect(options('detail').queryFn(signal())).rejects.toThrow();
		vi.mocked(server.get).mockResolvedValue({
			data: { data: [{ ...item(), encounter_uid: 'other' }] }
		});
		await expect(options('history').queryFn(signal())).rejects.toThrow();
	});
	it('discards a response when the user changes while loading', async () => {
		const read = options();
		vi.mocked(server.get).mockImplementation(async () => {
			state.actor = 'actor-b';
			return { data: { data: [item()] } };
		});
		await expect(read.queryFn(signal())).rejects.toThrow('branch session');
	});
	it('uses inclusive microsecond bounds across a daylight-saving day', () => {
		const date = parseDate('2026-03-08');
		expect(encounterDayBounds(date, date, 'America/New_York')).toEqual({
			started_from: '2026-03-08T05:00:00.000Z',
			started_to: '2026-03-09T03:59:59.999999Z'
		});
		expect(encounterDayBounds(undefined, undefined, 'Africa/Lagos')).toEqual({
			started_from: undefined,
			started_to: undefined
		});
	});
});
describe('encounter mutations', () => {
	it('does not allow update permission to authorize closure', async () => {
		state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.ENCOUNTERS_UPDATE];
		expect(canPerformEncounter(stores, 'branch-a', item(), 'assign_practitioner')).toBe(true);
		expect(
			await new EncounterStore(stores as RootStore).perform('branch-a', item(), 'complete')
		).toBe(false);
		expect(server.get).not.toHaveBeenCalled();
		expect(server.patch).not.toHaveBeenCalled();
	});
	it.each([
		['complete', 'completed'],
		['discontinue', 'discontinued']
	] as const)(
		'submits %s through the status endpoint after revalidation',
		async (action, status) => {
			expect(
				await new EncounterStore(stores as RootStore).perform('branch-a', item(), action)
			).toBe(true);
			expect(server.patch).toHaveBeenCalledWith('/encounters/branch/branch-a/encounter-a/status', {
				status
			});
		}
	);
	it('assigns an explicit valid practitioner through the documented endpoint', async () => {
		const uid = '11111111-1111-4111-8111-111111111111';
		expect(
			await new EncounterStore(stores as RootStore).perform(
				'branch-a',
				item(),
				'assign_practitioner',
				uid
			)
		).toBe(true);
		expect(server.patch).toHaveBeenCalledWith(
			'/encounters/branch/branch-a/encounter-a/practitioner',
			{ primary_practitioner_uid: uid }
		);
	});
	it('blocks invalid assignment, cross-branch requests and absent actions', async () => {
		const store = new EncounterStore(stores as RootStore);
		await store.perform('branch-a', item(), 'assign_practitioner', 'invalid');
		await store.perform('branch-b', item(), 'complete');
		await store.perform('branch-a', { ...item(), allowed_actions: [] }, 'complete');
		expect(server.get).not.toHaveBeenCalled();
		expect(server.patch).not.toHaveBeenCalled();
	});
	it('does not mutate when server eligibility disappears or the actor changes', async () => {
		vi.mocked(server.get).mockResolvedValue({ data: { data: { ...item(), allowed_actions: [] } } });
		const store = new EncounterStore(stores as RootStore);
		expect(await store.perform('branch-a', item(), 'complete')).toBe(false);
		vi.mocked(server.get).mockImplementation(async () => {
			state.actor = 'actor-b';
			return { data: { data: item() } };
		});
		expect(await store.perform('branch-a', item(), 'complete')).toBe(false);
		expect(server.patch).not.toHaveBeenCalled();
	});
	it('shows the backend domain error and never retries a closure', async () => {
		vi.mocked(server.patch).mockRejectedValue({
			isAxiosError: true,
			response: { status: 400, data: { message: 'Discharge the patient before closing.' } }
		});
		const store = new EncounterStore(stores as RootStore);
		expect(await store.perform('branch-a', item(), 'complete')).toBe(false);
		expect(store.actionError).toBe('Discharge the patient before closing.');
		expect(store.actionLoading).toBe(false);
		expect(server.patch).toHaveBeenCalledTimes(1);
	});
	it('allows scoped creation without encounter read and suppresses callbacks after a session change', async () => {
		state.permissions = [PERMISSIONS.ENCOUNTERS_CREATE];
		const payload = {
			patient_uid: 'patient-a',
			encounter_class: 'outpatient',
			encounter_types: [],
			reason_for_visit: null
		} as CreateEncounterPayload;
		vi.mocked(postEncounter).mockResolvedValue({ data: { data: item() } } as never);
		const store = new EncounterStore(stores as RootStore);
		const cb = vi.fn();
		await store.createEncounter('branch-a', payload, cb);
		expect(cb).toHaveBeenCalledTimes(1);
		vi.mocked(postEncounter).mockImplementation(async () => {
			state.actor = 'actor-b';
			return { data: { data: item() } } as never;
		});
		await store.createEncounter('branch-a', payload, cb);
		expect(cb).toHaveBeenCalledTimes(1);
	});
});
