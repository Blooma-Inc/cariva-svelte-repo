import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), patch: vi.fn(), put: vi.fn() } }));
import server from '$lib/requests';
import type { RootStore } from '../index.svelte';
import PermissionEditorStore from './index.svelte';
const permission = {
	uid: 'p',
	name: 'View patients',
	code: 'patients.read',
	module: 'patients',
	description: '',
	is_enabled: true
} as PermissionItem;
const role = {
	uid: 'role-a',
	name: 'Receptionist',
	scope: 'tenant',
	is_system: true,
	is_enabled: true
} as RoleItem;
let revision: string;
let overrides: UserPermissionOverrideItem[];
let catalog: PermissionItem[];
let roles: RoleItem[];
let permitted: boolean;
let manageBranches: boolean;
let session: string;
function summary(): UserAccessSummary {
	return {
		user_uid: 'person',
		revision,
		roles,
		overrides,
		permissions: catalog.map((item) => ({
			permission: item,
			is_granted:
				overrides.find((o) => o.permission_uid === item.uid)?.is_granted ?? !!roles.length,
			role_uids: roles.map((r) => r.uid),
			override_uid: overrides.find((o) => o.permission_uid === item.uid)?.uid ?? null,
			source: overrides.some((o) => o.permission_uid === item.uid) ? 'override_deny' : 'role'
		})),
		effective_permissions: catalog
			.filter(
				(item) => overrides.find((o) => o.permission_uid === item.uid)?.is_granted ?? !!roles.length
			)
			.map((item) => item.code),
		branch_uids: []
	};
}
function setup() {
	return new PermissionEditorStore(
		{
			AuthStore: {
				get sessionKey() {
					return session;
				}
			},
			PermissionStore: { canAll: () => permitted, can: () => manageBranches }
		} as unknown as RootStore,
		session,
		'person'
	);
}
beforeEach(() => {
	vi.resetAllMocks();
	revision = 'a'.repeat(64);
	overrides = [];
	catalog = [permission];
	roles = [role];
	permitted = true;
	manageBranches = false;
	session = 'actor-tenant';
	vi.mocked(server.get).mockImplementation(async (path) => {
		let data: unknown;
		if (path === '/staff/person') data = { uid: 'person', user_roles: [], branch_assignments: [] };
		else if (path === '/permissions/catalog') data = catalog;
		else if (path === '/permissions/users/person/access') data = summary();
		else if (path === '/role') data = [role, { ...role, uid: 'role-b' }];
		else throw new Error(`Unexpected endpoint ${path}`);
		return { data: { data } };
	});
});
it('loads authoritative defaults and provenance without per-role requests', async () => {
	roles = [role, { ...role, uid: 'role-b' }];
	const editor = setup();
	await editor.load();
	expect(editor.data?.access.roles).toHaveLength(2);
	expect(editor.data?.rows[0].roleDefault).toBe(true);
	expect(editor.data?.rows[0].savedAccess).toBe(true);
	expect(server.get).toHaveBeenCalledTimes(4);
});
it('uses one revision-protected atomic patch for allow, block and reset', async () => {
	catalog = [permission, { ...permission, uid: 'q' }, { ...permission, uid: 'r' }];
	overrides = [
		{
			uid: 'old',
			user_uid: 'person',
			permission_uid: 'r',
			is_granted: true
		} as UserPermissionOverrideItem
	];
	const editor = setup();
	await editor.load();
	vi.mocked(server.patch).mockImplementation(async () => {
		revision = 'b'.repeat(64);
		overrides = [
			{ uid: 'p-o', user_uid: 'person', permission_uid: 'p', is_granted: true },
			{ uid: 'q-o', user_uid: 'person', permission_uid: 'q', is_granted: false }
		] as UserPermissionOverrideItem[];
		return { data: { data: summary() } };
	});
	const result = await editor.save([
		{ uid: 'p', choice: 'allow' },
		{ uid: 'q', choice: 'block' },
		{ uid: 'r', choice: 'default' }
	]);
	expect(server.patch).toHaveBeenCalledExactlyOnceWith(
		'/permissions/users/person/overrides',
		{
			revision: 'a'.repeat(64),
			changes: [
				{ permission_uid: 'p', action: 'allow' },
				{ permission_uid: 'q', action: 'deny' },
				{ permission_uid: 'r', action: 'reset' }
			]
		},
		expect.anything()
	);
	expect(result?.success).toBe(true);
	expect(editor.data?.access.revision).toBe('b'.repeat(64));
});
it('refreshes on 409 and retains only the intended draft without retrying the write', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.patch).mockImplementation(async () => {
		revision = 'b'.repeat(64);
		throw new AxiosError('Conflict', '409', undefined, undefined, { status: 409 } as never);
	});
	const result = await editor.save([{ uid: 'p', choice: 'block' }]);
	expect(result?.success).toBe(false);
	expect(result?.draft[0].choice).toBe('block');
	expect(editor.data?.rows[0].choice).toBe('default');
	expect(editor.saveError).toContain('No submitted changes were applied');
	expect(server.patch).toHaveBeenCalledTimes(1);
});
it('honors the branch-management permission for protected edits', async () => {
	catalog = [{ ...permission, code: 'branches.manage' }];
	const editor = setup();
	await editor.load();
	expect(editor.data?.rows[0].is_enabled).toBe(false);
	await editor.save([{ uid: 'p', choice: 'block' }]);
	expect(server.patch).not.toHaveBeenCalled();
});
it('checks permissions and rejects a summary for another staff member', async () => {
	const editor = setup();
	permitted = false;
	await editor.load();
	expect(server.get).not.toHaveBeenCalled();
	permitted = true;
	vi.mocked(server.get).mockResolvedValue({ data: { data: { ...summary(), user_uid: 'other' } } });
	await editor.load();
	expect(editor.data).toBeNull();
});
it('does not populate state from a late response after a session change', async () => {
	const editor = setup();
	vi.mocked(server.get).mockImplementation(async () => {
		session = 'another-actor';
		return { data: { data: {} } };
	});
	await editor.load();
	expect(editor.data).toBeNull();
	expect(editor.error).toContain('access changed');
});
it('replaces roles against the revision and preserves explicit overrides in returned state', async () => {
	overrides = [
		{
			uid: 'old',
			user_uid: 'person',
			permission_uid: 'p',
			is_granted: false
		} as UserPermissionOverrideItem
	];
	const editor = setup();
	await editor.load();
	vi.mocked(server.put).mockImplementation(async () => {
		roles = [{ ...role, uid: 'role-b' }];
		revision = 'b'.repeat(64);
		return { data: { data: summary() } };
	});
	expect(await editor.saveRoles(['role-b'], false)).toBe(true);
	expect(server.put).toHaveBeenCalledWith(
		'/staff/person/roles',
		{ revision: 'a'.repeat(64), role_uids: ['role-b'] },
		expect.anything()
	);
	expect(editor.data?.rows[0].choice).toBe('block');
	expect(editor.data?.access.roles[0].uid).toBe('role-b');
});
it('requires explicit confirmation before removing all roles', async () => {
	const editor = setup();
	await editor.load();
	expect(await editor.saveRoles([], false)).toBe(false);
	expect(server.put).not.toHaveBeenCalled();
	vi.mocked(server.put).mockImplementation(async () => {
		roles = [];
		return { data: { data: summary() } };
	});
	expect(await editor.saveRoles([], true)).toBe(true);
	expect(editor.data?.access.roles).toEqual([]);
});
it('refreshes a role conflict without replaying the replacement', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.put).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, { status: 409 } as never)
	);
	expect(await editor.saveRoles(['role-b'], false)).toBe(false);
	expect(server.put).toHaveBeenCalledTimes(1);
	expect(editor.saveError).toContain('Access changed');
});

it('rejects a successful write response scoped to another staff member', async () => {
	const editor = setup();
	await editor.load();
	vi.mocked(server.patch).mockResolvedValue({
		data: { data: { ...summary(), user_uid: 'other' } }
	});
	const result = await editor.save([{ uid: 'p', choice: 'block' }]);
	expect(result?.success).toBe(false);
	expect(editor.data?.access.user_uid).toBe('person');
	expect(editor.data?.rows[0].choice).toBe('default');
});
