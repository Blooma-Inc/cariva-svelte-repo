# Permission editor: contract integration status

The updated OpenAPI contract is integrated in the tenant permission editor. The frontend no longer uses separate legacy upserts/deletes or per-role permission requests for this editor.

| Operation                 | Endpoint                                        | Frontend behavior                                                                                                                              |
| ------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Load authoritative access | `GET /permissions/users/{user_uid}/access`      | Uses revision, saved effective access, roles and override provenance.                                                                          |
| Load editable permissions | `GET /permissions/catalog`                      | Displays enabled tenant-assignable permissions.                                                                                                |
| Load available roles      | `GET /role`                                     | Uses the tenant role catalog.                                                                                                                  |
| Save overrides            | `PATCH /permissions/users/{user_uid}/overrides` | Sends one atomic patch with the reviewed revision and allow/deny/reset actions; unrelated overrides are preserved.                             |
| Replace assigned roles    | `PUT /staff/{staff_uid}/roles`                  | Sends the reviewed revision and selected role UIDs; existing overrides are preserved. Empty role sets require explicit confirmation in the UI. |

All editor reads and writes require `staff.read` and `staff.manage`. The server enforces tenant and branch-target restrictions. The frontend additionally disables editing `branches.manage` unless the caller holds it. Assigning roles containing that permission remains subject to server validation; the role catalog does not expose per-role editability flags.

Role and override drafts are saved separately because the contract provides separate transactions. The UI requires resolving an override draft before opening role changes, and disables override editing while a role draft is open.

A 409 `ACCESS_REVISION_CONFLICT` refreshes authoritative state, retains the user's intended draft for review, and does not automatically replay the write. The UI reports that the rejected transaction applied no submitted changes. Other errors trigger a reload to establish actual state, including uncertain network outcomes. Responses are checked against the target staff member and active session before acceptance.

## Remaining environment verification

Publishing OpenAPI does not prove deployment or cache behavior in a particular environment. Verify the following against the target backend:

- Branch-restricted staff managers can read and update eligible staff, and cannot access cross-branch or tenant-wide management targets.
- Successful override and role transactions invalidate the affected tenant/user effective-permission cache. The next protected request and `/permissions/me` must reflect the change without waiting for TTL expiry or requiring a new login.
- Mixed allow/deny/reset batches are atomic; a stale revision or any invalid/non-assignable permission leaves the entire batch unapplied.
- Role replacement preserves overrides, rejects platform/disabled/non-system roles, and requires `branches.manage` for roles granting it.
- Empty role sets and retained overrides produce the documented effective access.

The frontend invalidates its local permission/staff caches after writes. It does not claim to push changes into another staff member's already-open browser session.

This is access-control maintenance, with no clinical-data or FHIR resource changes.

## Single-role policy and historical role reads

The product rule is now at most one active role per tenant staff member. The frontend enforces single selection and rejects multiple role UIDs. The published backend contract still permits up to 50 roles, so server enforcement is outstanding. Staff-list/detail reads also need to exclude revoked role history; see [the focused handoff](single-staff-role-and-revoked-role-read-handoff.md). Refreshing a response containing historical assignments cannot fix the displayed role by itself.
