# Encounter workspace backend handoff

Date: 29 November 2026  
Status: Proposed contract for backend implementation

## Goal and first frontend slice

Build a branch-scoped encounter workspace with a searchable, paginated table and a details sheet. Reception can see visit information and handle permitted administrative tasks; encounter closure is separately authorized. Reuse the existing encounter lifecycle and endpoints.

The table needs encounter number, patient name and number, primary practitioner, care setting, status, and start time. Details need the visit reason, timestamps, appointment connection, practitioner assignment, status history, and practitioner history.

Clinical notes, diagnoses, prescriptions, new admission/discharge workflows, and a separate waiting-room lifecycle are outside this slice. Encounters currently start as `in_progress` when created; do not introduce another Start action.

## Existing contracts to retain

Paths below are relative to `/api/v1`.

| Method and path                                                            | Purpose                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `GET /encounters/branch/{branch_uid}`                                      | Paginated encounter list                                |
| `POST /encounters/branch/{branch_uid}`                                     | Create a walk-in encounter                              |
| `GET /encounters/branch/{branch_uid}/{encounter_uid}`                      | Encounter details                                       |
| `PATCH /encounters/branch/{branch_uid}/{encounter_uid}/practitioner`       | Set or change primary practitioner                      |
| `PATCH /encounters/branch/{branch_uid}/{encounter_uid}/status`             | Complete or discontinue                                 |
| `GET /encounters/branch/{branch_uid}/{encounter_uid}/history`              | Status history                                          |
| `GET /encounters/branch/{branch_uid}/{encounter_uid}/practitioner-history` | Practitioner assignment history                         |
| `GET /encounter-types`                                                     | Classification options                                  |
| `POST /appointments/branch/{branch_uid}/{appointment_uid}/encounters`      | Create a linked encounter from a checked-in appointment |

Retain the response envelope and offset pagination. Existing list parameters include `q`, `limit`, `offset`, `appointment_uid`, `patient_uid`, `part_of_encounter_uid`, `primary_practitioner_uid`, `encounter_class`, `status`, `started_from`, and `started_to`.

Document the actual search fields, stable ordering, and date-boundary semantics. Search should support encounter number, patient name, and patient number without requiring a separate patient-directory request. Use deterministic ordering with a unique tie-breaker. Date filters must operate on instants; the frontend derives selected-day boundaries in the branch timezone.

## 1. Add display summaries

Keep existing scalar identifiers and fields. Extend list and detail responses with:

| Field                  | Shape                                         | Notes                                                                 |
| ---------------------- | --------------------------------------------- | --------------------------------------------------------------------- |
| `patient`              | `{ uid, display_name, patient_no }` or `null` | Use the tenant patient number                                         |
| `primary_practitioner` | `{ uid, display_name }` or `null`             | Distinguish unassigned from unavailable using the existing scalar UID |
| `allowed_actions`      | Array of action strings                       | Always present, including an empty array                              |

Include a nullable `created_by: { uid, display_name }` summary in details. Enrich status history with nullable `changed_by`, and practitioner history with nullable `changed_by`, `previous_practitioner`, and `primary_practitioner` summaries while retaining their existing UID fields.

Resolve summaries with scoped joins or batched queries, avoiding a query for each row. Deleted, inaccessible, or unavailable related records must not cause the entire encounter list to fail. Return null summaries where appropriate and preserve existing record visibility rules. Return only identity information needed to display the encounter; do not expose unrelated staff, clinical, or authentication information.

Minimal summaries should be available through encounter permissions without granting `staff.read`, `branches.read`, or broad patient-directory access. Opening a full patient profile remains separately permission-gated.

Use the same projection for list/detail and, where these endpoints return encounter items, create/update responses and appointment-linked encounter creation.

## 2. Return server-calculated actions

Proposed action names:

| Action                | Eligibility                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `assign_practitioner` | Caller can update encounters and encounter is `in_progress`                                           |
| `complete`            | Caller can close encounters, status permits completion, and no active admission prevents closure      |
| `discontinue`         | Caller can close encounters, status permits discontinuation, and no active admission prevents closure |

Preserve current lifecycle rules: an `in_progress` encounter can complete or discontinue; a `discharged` encounter can only complete; terminal records have no close actions. Preserve admission checks, end-time rules, and any other existing domain restrictions. Do not broaden transitions to satisfy this table.

Centralize eligibility so response actions and mutation endpoints agree. Direct mutation requests must independently recheck permissions, scope, and current state inside the mutation transaction. Never rely on the frontend having received an action earlier.

An action list reflects eligibility when fetched; it is not an authorization token. Denied or stale requests must leave encounter and history records unchanged. Document existing error codes and messages; if standardizing state conflicts to 409, document that change explicitly rather than silently changing the current 400 behavior. Permission failures remain 403.

## 3. Separate closure permission from administrative updates

Current finding: receptionists receive `encounters.update`, and the status endpoint uses that same permission. It currently authorizes both practitioner assignment and encounter closure.

Proposed permission contract:

| Operation                   | Permission                                    |
| --------------------------- | --------------------------------------------- |
| List, details, and history  | `encounters.read`                             |
| Walk-in creation            | `encounters.create`                           |
| Appointment-linked creation | `appointments.update` AND `encounters.create` |
| Practitioner assignment     | `encounters.update`                           |
| Complete or discontinue     | New `encounters.close`                        |

Retain receptionist read/create/update grants for administrative work; do not grant `encounters.close` by default. Add the new permission to seeding, the explicit role-permission matrix, and applicable clinical/admin default grants according to the intended closure policy. Document the final defaults for frontend review. Existing custom roles need an explicit migration or assignment plan; do not grant closure to every existing update holder automatically.

Enforce permissions rather than checking role names. Review the encounter routes' current tenant-admin branch exception and use the established branch authorization policy consistently. A receptionist operates in the token's branch without a branch selector or branch-directory permission. Document any additional permission needed for cross-branch access.

The frontend will need the new permission returned by `/permissions/me` and an updated permission enum.

## 4. Practitioner selection and branch context

Provide or identify a scoped practitioner-options contract usable with encounter update permission. Options need only `{ uid, display_name }`, pagination/search for larger lists, and active assignment to the authorized branch. Assignment must validate eligibility again on submission. Do not require broad staff-directory access or use availability schedules as the only source of eligible practitioners.

Provide or identify minimal authorized branch context for encounter readers: branch UID, name, and valid timezone. Reuse an appropriate existing contract if its permission gate fits encounter-only users. Do not require `appointments.read` or `branches.read` solely to display encounter timestamps. No new endpoint is required if an existing scoped response already supplies these fields.

## 5. Appointment connection

The existing encounter list supports `appointment_uid`; retain this as the lookup contract for View encounter from a fulfilled appointment. Document whether one appointment can link to multiple encounters, ordering, and how an empty result is represented. The frontend must handle zero, one, or multiple results according to the documented cardinality.

Appointment-linked creation already returns an encounter UID. The frontend can use that response to open the encounter immediately when the user has `encounters.read`; creation must still work for users who lack read permission.

For navigating from encounter details back to an appointment, expose a minimal scoped link using the existing relation and its actual cardinality. Do not invent a singular `appointment_uid` if the data model permits multiple links. Appointment details remain gated by `appointments.read`; do not embed unrelated appointment/patient information through this link.

## Acceptance checks

- Lists and details provide consistent summaries and action arrays without per-row directory requests.
- Search, combined filters, stable pagination, and branch-local date filtering behave as documented.
- Encounter readers cannot retrieve records, identity summaries, history, or options from unauthorized tenants/branches.
- Reception can create and assign within its branch but cannot close without an explicitly granted closure permission; direct endpoint calls are tested.
- Authorized clinical users can complete/discontinue only in valid states. Active admissions prevent closure. Discharged encounters can only complete.
- Simultaneous closure/assignment requests cannot bypass state checks or create incorrect audit history.
- Hidden/deleted related records produce safe nullable summaries rather than list failures.
- Mutation responses, subsequent reads, and history agree; rejected requests leave records unchanged.
- Linked appointment lookup and navigation honor the documented relation cardinality and separate read permissions.
- Eligible practitioner options require no staff-directory grant; invalid assignments are rejected on submission.

## Backend delivery

Return updated OpenAPI documentation, example list/detail/history responses, final action names, permission matrix changes and rollout instructions, context/options contracts, appointment-link cardinality, and test results. Route descriptions must list exact required permissions and conditional cross-branch restrictions.

This handoff preserves Cariva's existing encounter statuses and lifecycle. Display projections, actions, and closure permission are application workflow contracts, not a claim of FHIR conformance. No new FHIR mappings are proposed here; retain the backend's existing FHIR R5 encounter/admission decisions and explicitly document any semantic changes during implementation.
