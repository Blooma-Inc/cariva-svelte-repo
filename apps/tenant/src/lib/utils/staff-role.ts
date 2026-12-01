export function staffRoleLabel(role: RoleItem | null | undefined) {
	return role?.name ?? 'No role assigned';
}
