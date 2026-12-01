# Tenant-wide patient identity request tracking

## Problem and frontend status

Tenant staff can submit an identity correction, but they need to track requests across their patients as well as within a patient record.

The updated OpenAPI contract now documents both the patient-specific history at `GET /patients/{patient_uid}/identity-correction-requests` and the tenant-wide collection at `GET /patients/identity-correction-requests`. Both reads require `patients.read` plus `patient_corrections.read`; submission separately requires `patients.read` plus `patient_corrections.create`.

The tenant frontend now includes **Patients → Requests**, patient-specific history, receipt links, all-status tracking, safe summary rows, search, submission-date and status filters, and server pagination. Patient history links to a patient-filtered tenant collection. Creation/cancellation invalidate both lists; explicit refresh supports decisions made in the platform app. The documented collection includes patient and submitter summaries, `changed_fields`, decision reasons, and view-only allowed actions. Date bounds are inclusive timezone-aware timestamps. No under-review state has been introduced.

The requirements below remain the handoff and acceptance reference. Actual role grants and deployment still need verification in the target backend environment; publishing OpenAPI does not establish those results.

## Required collection endpoint

Proposed path, relative to `/api/v1`:

`GET /patients/identity-correction-requests`

- Require authenticated tenant context, `patients.read` and `patient_corrections.read`, both.
- Infer tenant ownership from the authenticated context. Do not accept a client-selected tenant ID or require branch directory/management permissions.
- Return only requests originating in the current tenant for patients with an active current-tenant link, consistent with the existing patient-specific history contract. Do not expose another tenant's requests for a shared global patient.
- This is tenant-wide history across permitted patients and submitting staff. If a separate own-requests-only policy is intended, document that explicitly rather than silently changing this scope.
- Register the static collection route before `/patients/{patient_uid}` so it does not resolve as a patient UUID.

### Filters and pagination

| Parameter                    | Proposed behavior                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `patient_uid`                | Optional filter to one actively linked patient.                                                                                 |
| `status`                     | Optional; omit to return all supported statuses.                                                                                |
| `q`                          | Optional search by patient name, current-tenant patient number or request reference; no NIN search or unscoped identity lookup. |
| `created_from`, `created_to` | Optional ISO timestamps, matching the existing history filters. Document inclusive/exclusive bounds and timezone handling.      |
| `offset`                     | Non-negative integer; default 0.                                                                                                |
| `limit`                      | 1–100; default 20.                                                                                                              |

Use stable ordering: `created_at DESC, uid DESC`. Apply tenant, link and permission scope before search, totals and pagination.

### Response

Retain the existing correction pagination shape: `data: { items, total, offset, limit }`, with `meta: null` in the normal response envelope.

Each summary item needs:

- `uid`, `patient_uid`, `status`, `origin`, `created_at`, `decided_at`.
- Current-tenant patient summary: `patient: { uid, display_name, patient_no }`. Derive the patient number from the current tenant link. This avoids a frontend patient-detail fetch for every row.
- `changed_fields`: identity field names only, sufficient to describe the requested correction without exposing proposed identifier values in the collection.
- `decision_reason` when approved, rejected or cancelled, or null while pending.
- Requester summary if permitted: `submitted_by: { uid, display_name }`, or null for unavailable legacy information.
- Permitted summary actions if supplied by the existing correction model. A protected detail read must still precede cancellation or review decisions.

Do not include raw NIN, full current identity, original proposals, verification references/documents or a decision proposal hash in this aggregate summary. Continue using the existing protected tenant detail endpoint for an individual request. Do not return platform-only review detail to tenant callers.

## Required permission grants

Verify role seeding and effective grants for the roles allowed to submit corrections, including receptionists and whichever branch/tenant administration roles have that workflow. A default role with `patient_corrections.create` should also receive `patient_corrections.read` so it can track outcomes, together with the existing `patients.read` prerequisite.

Keep explicit permission overrides/denials authoritative. Do not make the frontend treat create permission as read permission, and do not grant platform review privileges to tenant roles. Verify grants in the actual target environment, not only seed definitions.

## Pending versus under review

Current documented statuses are `pending`, `approved`, `rejected` and `cancelled`. The frontend labels `pending` as **Pending review**, meaning no decision has been recorded; it does not claim that a reviewer has begun work.

If a distinct **Under review** stage is required, expose an audited backend transition or a documented `review_started_at` field. Update list filters, detail/creation responses, lifecycle rules and allowed actions consistently. Specify how review starts, whether cancellation is still allowed, and how simultaneous reviewers are handled. Do not infer this stage from a request being pending or from a reviewer opening a frontend screen.

## Frontend integration after the contract is published

1. Add tenant **Patients → Requests** at `/patients/requests`, alongside the existing patient-specific history.
2. Show patient name/tenant number, requested field names, status, submission/decision dates and permitted detail actions in the shared DataTable.
3. Provide status, patient/search and date filtering with server pagination; default to all statuses for tracking.
4. Refresh aggregate and patient-specific lists after submission/cancellation, and support explicit refresh for decisions made in the separate platform app.
5. Keep navigation, query keys, reads and mutations scoped to the signed-in actor, current tenant and effective permissions.

## Acceptance checks

- A permitted tenant submitter can find a newly submitted request in both the tenant-wide list and the patient's history.
- Approval/rejection updates the displayed status, decision date and decision reason after refresh, including when all/pending filters are used.
- A shared patient linked to tenants A and B exposes only A's requests to A and B's requests to B; count/search/filter combinations cannot disclose the other tenant's records.
- Missing read permission, revoked access, tenant switches and inactive/out-of-scope links cannot expose request summaries or protected details.
- Empty data, filtered no results and request failures are distinguishable; pagination is stable and totals refer to the permitted filtered collection.
- Default role grants allow the intended submitters to track requests; explicit denials remain effective.
- Tenant responses never expose original NIN proposals or platform-only evidence/review data.
- If an under-review stage is implemented, it reflects a real server-side event and has documented, tested transition/cancellation rules.
