import { expect, it } from 'vitest';
import { staffRoleLabel } from './staff-role';
import { roleAssignmentSchema } from './permission-editor';
it('shows the current role or an unassigned label', () => {
	expect(staffRoleLabel(null)).toBe('No role assigned');
	expect(staffRoleLabel(undefined)).toBe('No role assigned');
	expect(staffRoleLabel({ name: 'Nurse' } as RoleItem)).toBe('Nurse');
});
it('accepts a single role or null and rejects arrays and missing values', () => {
	const uid = '11111111-1111-4111-8111-111111111111';
	expect(roleAssignmentSchema.safeParse({ role_uid: uid, confirmEmpty: false }).success).toBe(true);
	expect(roleAssignmentSchema.safeParse({ role_uid: null, confirmEmpty: true }).success).toBe(true);
	expect(roleAssignmentSchema.safeParse({ role_uid: [uid], confirmEmpty: false }).success).toBe(
		false
	);
	expect(roleAssignmentSchema.safeParse({ confirmEmpty: false }).success).toBe(false);
});
