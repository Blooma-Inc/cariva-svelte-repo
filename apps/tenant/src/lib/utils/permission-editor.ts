import { z } from 'zod';
import type { RootStore } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';

export const overrideChoices = {
	default: 'Use role default',
	allow: 'Allow',
	block: 'Block'
} as const;
export const permissionEditorSchema = z.object({
	search: z.string(),
	moduleSearch: z.string(),
	rows: z.array(z.object({ uid: z.string(), choice: z.enum(['default', 'allow', 'block']) }))
});
export type PermissionEditorForm = z.infer<typeof permissionEditorSchema>;
export type OverrideChoice = PermissionEditorForm['rows'][number]['choice'];
export type PermissionEditorRow = PermissionItem & {
	roleDefault: boolean;
	overrideUid?: string;
	savedAccess?: boolean;
	choice: OverrideChoice;
};
export interface PermissionEditorData {
	staff: UserProfileItem;
	access: UserAccessSummary;
	roleCatalog: RoleItem[];
	rows: PermissionEditorRow[];
	unlistedOverrides: number;
}
export function canEditPermissions(root: RootStore) {
	return (
		!!root.AuthStore.sessionKey &&
		root.PermissionStore.canAll([PERMISSIONS.STAFF_READ, PERMISSIONS.STAFF_MANAGE])
	);
}
export function permissionRows(
	catalog: PermissionItem[],
	defaults: PermissionItem[],
	overrides: UserPermissionOverrideItem[]
): PermissionEditorRow[] {
	const allowed = new Set(defaults.map((item) => item.uid));
	const existing = new Map(overrides.map((item) => [item.permission_uid, item]));
	return catalog
		.map<PermissionEditorRow>((item) => {
			const override = existing.get(item.uid);
			return {
				...item,
				roleDefault: allowed.has(item.uid),
				overrideUid: override?.uid,
				choice: override ? (override.is_granted ? 'allow' : 'block') : 'default'
			};
		})
		.sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
}
export function permissionAccess(row: PermissionEditorRow, choice: OverrideChoice) {
	if (choice === row.choice && row.savedAccess !== undefined) return row.savedAccess;
	return choice === 'default' ? row.roleDefault : choice === 'allow';
}
export function permissionChanges(
	rows: PermissionEditorRow[],
	draft: PermissionEditorForm['rows']
) {
	const initial = new Map(rows.map((row) => [row.uid, row]));
	return draft.flatMap((item) => {
		const row = initial.get(item.uid);
		return row && row.is_enabled && item.choice !== row.choice
			? [{ row, choice: item.choice }]
			: [];
	});
}

export function accessRows(
	catalog: PermissionItem[],
	access: UserAccessSummary,
	canManageBranches: boolean
): PermissionEditorRow[] {
	const roleDefaults = access.permissions
		.filter((item) => item.role_uids.length > 0)
		.map((item) => item.permission);
	return permissionRows(catalog, roleDefaults, access.overrides).map((row) => ({
		...row,
		savedAccess: access.effective_permissions.includes(row.code),
		is_enabled: row.is_enabled && (row.code !== PERMISSIONS.BRANCHES_MANAGE || canManageBranches)
	}));
}
export const roleAssignmentSchema = z.object({
	role_uids: z.array(z.uuid()).max(50),
	confirmEmpty: z.boolean(),
	search: z.string()
});
