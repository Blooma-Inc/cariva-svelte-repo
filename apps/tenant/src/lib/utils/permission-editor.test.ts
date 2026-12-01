import { expect, it } from 'vitest';
import {
	permissionRows,
	permissionChanges,
	permissionAccess,
	accessRows
} from './permission-editor';
const permission = {
	uid: 'p',
	name: 'View patients',
	code: 'patients.read',
	module: 'patients',
	description: '',
	is_enabled: true
} as PermissionItem;
it('keeps inheritance separate from explicit allow and block', () => {
	const inherited = permissionRows([permission], [permission], [])[0];
	expect(inherited.choice).toBe('default');
	expect(permissionAccess(inherited, 'default')).toBe(true);
	expect(permissionChanges([inherited], [{ uid: 'p', choice: 'default' }])).toEqual([]);
	const blocked = permissionRows(
		[permission],
		[permission],
		[{ uid: 'override', permission_uid: 'p', is_granted: false } as UserPermissionOverrideItem]
	)[0];
	expect(blocked.choice).toBe('block');
	expect(permissionAccess(blocked, 'block')).toBe(false);
	expect(permissionAccess(blocked, 'default')).toBe(true);
});
it('detects removing a redundant override even when access stays allowed', () => {
	const row = permissionRows(
		[permission],
		[permission],
		[{ uid: 'override', permission_uid: 'p', is_granted: true } as UserPermissionOverrideItem]
	)[0];
	expect(permissionChanges([row], [{ uid: 'p', choice: 'default' }])).toHaveLength(1);
});
it('ignores unknown or disabled permissions and preserves metadata names', () => {
	const rows = permissionRows([{ ...permission, is_enabled: false }], [], []);
	expect(rows[0].code).toBe('patients.read');
	expect(
		permissionChanges(rows, [
			{ uid: 'unknown', choice: 'allow' },
			{ uid: 'p', choice: 'allow' }
		])
	).toEqual([]);
});

it('uses saved effective access from the server and restricts branch-management edits', () => {
	const access = {
		permissions: [{ permission, role_uids: ['role'] }],
		overrides: [],
		effective_permissions: [],
		roles: []
	} as unknown as UserAccessSummary;
	const row = accessRows([permission], access, false)[0];
	expect(row.roleDefault).toBe(true);
	expect(permissionAccess(row, 'default')).toBe(false);
	const restricted = accessRows([{ ...permission, code: 'branches.manage' }], access, false)[0];
	expect(restricted.is_enabled).toBe(false);
});
