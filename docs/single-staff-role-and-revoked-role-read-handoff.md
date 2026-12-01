# One active role per staff member and correct role reads

## Product rule

A tenant staff member has at most one active role. Assigning another role replaces the previous assignment. Removing the role leaves no active role. Explicit permission overrides remain preserved under the current access-editor contract.

The frontend now uses a single-choice role selector, rejects multiple role UIDs before mutation, requires confirmation for removal, and checks that the mutation response's role set matches the requested replacement. The existing wire format remains `role_uids: [uid]` or `role_uids: []`.

## Confirmed stale-role read path

`AccessEditorService.assign_roles` marks replaced assignments with `revoked_at`, retaining their audit history. `UserRoleRepository.get_by_user_uid` filters `revoked_at IS NULL`, so the access summary can correctly return the new active role set.

However, the inspected `UserRepository` staff-list/detail paths load `User.user_roles` through `selectinload(User.user_roles).selectinload(UserRole.role)` without filtering revoked assignments. The relationship itself has no active-assignment criterion. `PlatformTenantUserRoleItem` omits revocation metadata, leaving the frontend unable to distinguish historical assignments in these responses. Refreshing them can return the removed role again.

## Required backend changes

1. Set `RoleAssignmentPatch.role_uids` to a maximum of one item. Reject multiple role UIDs before any write, preserving the current revision/conflict behavior.
2. Enforce the same rule on every tenant role-assignment path, including staff creation and provisioning. Keep platform-role policy separate.
3. Return only active, non-deleted role assignments for the current tenant from staff list/detail, branch staff, current-user and profile endpoints. Keep history available separately for audit purposes.
4. Preserve the response collection shape: zero active roles means `user_roles: []`; one active role means one item. Do not retain a removed role as a display fallback.
5. Keep authoritative access summaries, effective permissions and fresh authentication claims consistent with those assignments. Invalidate affected caches after a successful transaction.
6. Identify existing staff with multiple active roles for explicit reconciliation. Do not silently pick the first assignment. Once reconciled, consider a database constraint preventing concurrent creation of multiple active assignments for the same tenant/user while retaining revoked audit history.

## Acceptance checks

- Replace Nurse with Receptionist: summary, staff list/detail, branch staff and current-user/profile reads show only Receptionist.
- Remove the role: the above reads return no assigned role; historical Nurse/Receptionist rows do not reappear after refresh or login.
- Assign then remove then reassign the same role: exactly one active assignment remains.
- A multi-role payload is rejected without partial changes.
- Concurrent assignments do not create multiple active roles.
- Other tenants' assignments and platform-role policy remain isolated.
- Existing explicit overrides remain preserved, and effective access follows the documented server policy for a user with no assigned role.

The frontend additionally invalidates all staff-list, branch-list and staff-detail caches after role changes and displays an explicit unassigned state. These changes cannot correct a backend response that still contains historical assignments without revocation metadata.

No clinical-data or FHIR resource changes are required.
