# Investigations: permission-based access backend handoff

Date: 11 December 2026\
Status: Product policy approved; backend source and frontend alignment implemented locally. Deployment and live verification pending.

Access baseline: [CARIVA-ACCESS-001 revision 2](patient-data-access-policy.md). This supersedes the role-code eligibility requirements in the [original investigations handoff](encounter-investigations-backend-handoff.md) for investigations and laboratory workflows. Other clinical modules and practitioner selection are outside this change.

## Problem and approved behavior

Roles bundle default permissions. An operation must be authorized by the actor's effective permissions, tenant/patient scope, active operational branch access and workflow state. A role name or code must neither grant an operation nor veto a valid permission grant.

For example, an active nurse assigned to the source branch with `patients.read`, `investigations.read` and `laboratory.process` can accept an order and record its specimen. That grant does not authorize result entry or release. Adding `laboratory.results_record` permits result entry; release separately requires `laboratory.results_release`. A `lab_technician` without the required effective permission remains denied.

Retain the Laboratory role as a default permission bundle. Do not grant laboratory permissions to all nurses, replace anyone's role, add a second active role, or change existing test-account access as part of this implementation. Individual grants remain explicit administrative decisions. Professional credentials, if introduced later, need their own published model and policy; a role code is not credential verification.

## Repository evidence

Reviewed the current frontend `.docs/openapi.json` and the adjacent local `cariva-server` source. This is source evidence, not proof of the deployed backend version or database seed state.

| Backend location                                                | Existing role coupling to revise                                                                                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/services/investigation_order_policy.py`                    | `CLINICAL_ROLES`, `LABORATORY_ROLES`, `roles_for` and `action_reasons` impose role allowlists.                                                           |
| `app/services/investigation_order_service.py`                   | `eligible`, `actor_roles`, creation eligibility, worklist reads, draft actions and private history depend on those roles.                                |
| `app/services/investigation_report_policy.py`                   | `report_actions` imposes a clinical/laboratory role split.                                                                                               |
| `app/services/investigation_report_service.py`                  | Private reads, report actions and `performer_name` use laboratory role membership.                                                                       |
| `app/repositories/investigation_order_repository.py`            | `actor` and `role_hints` join role assignments and filter by role codes; preserve the independent staff/tenant/branch checks when replacing this lookup. |
| `app/api/v1/investigations/order_router.py`, `report_router.py` | Descriptions and errors advertise role eligibility alongside permissions.                                                                                |

Audit all callers, collection filters, authorization helpers, replay paths and tests; changing only the mutation dependency leaves role vetoes in projections and private reads.

## Authorization contract

Use the existing effective-permission resolver, including role defaults and explicit user allow/block overrides with its established precedence. Resolve current permissions server-side; do not trust client grants, JWT role labels or a cached `allowed_actions` result as mutation authority.

For operational worklists and mutations, independently require active tenant staff, an active source branch, active assignment to that branch and the existing token/source-branch authority rule. Preserve the current additional `branches.manage` requirement when the token branch differs or is absent. That grant does not replace active branch assignment or any clinical/laboratory permission. Resolve tenant, patient link, encounter, order, specimen and report relationships on the server and retain RLS restrictions.

Patient history, exact order reads and released-report reads retain their existing tenant-wide scope without a selected branch or `branches.manage`. Encounter reads retain their current encounter-read scope. Do not introduce operational branch requirements into these history reads.

All routes below are relative to `/api/v1`. Each row requires every listed permission; role-code allowlists do not apply.

| Operation / route                                                                                    | Effective permissions                                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /investigation-catalogue`, `GET /investigation-catalogue/{test_uid}`                            | `investigations.read`                                                                       |
| `GET /encounters/branch/{branch_uid}/{encounter_uid}/investigations`                                 | `encounters.read`, `investigations.read`                                                    |
| `POST /encounters/branch/{branch_uid}/{encounter_uid}/investigations`                                | `patients.read`, `encounters.read`, `investigations.read`, `investigations.create`          |
| `GET /patients/{patient_uid}/investigations`, `GET /investigations/{order_uid}`                      | `patients.read`, `investigations.read`                                                      |
| `GET /investigations/branch/{branch_uid}/worklist`                                                   | `patients.read`, `investigations.read`; active operational branch access                    |
| `GET /laboratory/branch/{branch_uid}/orders`                                                         | `patients.read`, `investigations.read`, `laboratory.read`; active operational branch access |
| `POST /investigations/{order_uid}/accept`, `/specimens`, `/not-performed`                            | `patients.read`, `investigations.read`, `laboratory.process`                                |
| `POST /investigations/{order_uid}/cancel`                                                            | `patients.read`, `investigations.read`, `investigations.cancel`                             |
| `GET /investigations/{order_uid}/reports`, `/reports/{report_uid}`, `/history`                       | `patients.read`, `investigations.read`; private-content rule below                          |
| `POST /investigations/{order_uid}/reports`, `PATCH /investigations/{order_uid}/reports/{report_uid}` | `patients.read`, `investigations.read`, `laboratory.results_record`                         |
| `POST /investigations/{order_uid}/reports/{report_uid}/release`                                      | `patients.read`, `investigations.read`, `laboratory.results_release`                        |
| `POST /investigations/{order_uid}/reports/{report_uid}/corrections`, `/entered-in-error`             | `patients.read`, `investigations.read`, `laboratory.results_correct`                        |
| `POST /investigations/{order_uid}/reports/{report_uid}/reviews`                                      | `patients.read`, `investigations.read`, `investigations.review`                             |

Editing a correction draft additionally requires `laboratory.results_correct`; releasing it requires both `laboratory.results_release` and `laboratory.results_correct`. Creating the correction remains separately authorized by `laboratory.results_correct`. `laboratory.read`, `laboratory.process` and legacy create/update/manage grants do not imply result-record, release, correct or review authority. Do not add `laboratory.read` as a new prerequisite for individual mutations.

The same permission-based rule replaces the clinical role allowlist for investigation creation, cancellation, clinical follow-up and report review. A person can hold both laboratory and clinical permissions; evaluate each operation independently. This does not change practitioner eligibility for encounter assignment, prescribing or other modules.

## Private content, attribution and action hints

- Unreleased/abandoned drafts and private audit content require `patients.read` AND `investigations.read`, current operational source-branch access, and at least one of `laboratory.results_record`, `laboratory.results_release` or `laboratory.results_correct`. Neither a laboratory role, laboratory worklist read permission nor processing permission alone permits private content. Keep existing exact-read concealment and filter private data before counts/pagination, summaries, events and diffs.
- Preserve current self-recorded collection and self-performer frontend boundaries. An appropriately permitted nurse recording themselves must pass without a laboratory role. For a newly selected performer, replace role-code validation with active tenant/source-branch assignment and effective `patients.read`, `investigations.read` and `laboratory.results_record` permissions. Validate a different performer independently of the submitting actor if the backend supports that payload; do not add a broad staff-directory dependency or a new selector in this change.
- Preserve recorded performer, collector, recorder, releaser and reviewer attribution. Permission/role changes must not rewrite history. Retaining an unchanged historical performer during a later correction must follow the existing provenance rule; do not retroactively require an old performer to remain employed or copy the correcting actor into their place.
- Compute `allowed_actions`, blocking reasons, `creation_eligibility`, draft visibility and collection eligibility from the same current permission, operational-access and lifecycle rules used by direct requests. Avoid per-row permission lookups by batching/caching only within the authorized request scope.
- Reauthorize idempotent retries with current effective grants and staff/branch access. Revoked or explicitly blocked permissions deny replay. A role-label change with identical effective grants and branch access must not deny it. Keep the exact receipt/key/context semantics and omit stale actionable hints on replay.

Preserve all existing lifecycle and integrity rules: creation only in an `in_progress` encounter, supported post-closure operations, expected revisions, immutable released reports, correction lineage, specimen/performer attestations, required result validation, audit history and atomic receipts. This handoff changes authorization policy, not clinical workflow or result validation.

## Delivery in small chunks

1. Replace role-dependent actor queries and order/report policies with effective-permission and independent operational-access checks. Cover projections, private reads, collection/performer validation and retries, then run focused authorization/service tests.
2. Align route descriptions, reason/error semantics, backend documentation and regression fixtures. Keep existing endpoint/payload/envelope shapes where possible. An ineligibility error may still describe inactive staff or branch access, but must not cite an unsupported role. Export updated OpenAPI with the permission/scope matrix and representative authorized/denied responses.
3. Review central permission definitions and default role seeds. Retain the existing Laboratory bundle and single-active-role model; preserve custom grants and explicit overrides. State whether reseeding or any migration is actually required. Do not use permission reseeding as a substitute for fixing runtime role checks, and do not reseed deployed environments as part of this handoff.

No new role, permission or database schema is expected solely for removing these allowlists. If implementation reveals a schema requirement, document the concrete need before adding it. Existing historical records and role assignments must be preserved.

## Acceptance checks

Use synthetic records and direct API requests as well as action projections. Exercise current effective grants, including explicit blocks, rather than relying on role defaults alone.

| Scenario                                                                                        | Required result                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nurse/custom-role staff with base reads and `laboratory.process`, assigned to source branch     | Laboratory acceptance, collection and non-performance succeed in valid states. Worklist additionally needs `laboratory.read`; result entry/release remain denied.   |
| Nurse/custom-role staff with base reads and only `laboratory.read`                              | Laboratory worklist succeeds; private drafts and all writes remain denied.                                                                                          |
| Non-laboratory-role staff with base reads and only result-record authority                      | Private drafts and valid initial draft create/update succeed; release, correction and withdrawal remain denied.                                                     |
| Actor with only release or correction authority plus base reads and operational access          | Private reads and the specifically granted action succeed; unrelated writes remain denied. Correction editing/release enforce their combined grants.                |
| `lab_technician` missing or explicitly blocked on a required grant                              | Direct request denied and action absent regardless of role label. Removing a base read also denies the operation.                                                   |
| Same effective grants and operational access, different role codes                              | Identical reads/actions/creation eligibility and mutation outcomes for all investigation operations. Include clinical follow-up, ordering, cancellation and review. |
| Tenant/branch admin without required clinical grants                                            | No implicit investigation, private-report or mutation access.                                                                                                       |
| Inactive staff, inactive branch, revoked assignment or unauthorized source branch               | Operational queues, private reads and writes denied despite permissions. `branches.manage` alone cannot bypass this.                                                |
| Permitted branchless history reader                                                             | Tenant-wide history/released reports remain readable, private content/actions remain withheld without operational authority.                                        |
| Wrong tenant/patient/encounter/order/report/specimen or foreign selected performer              | Denied without data leakage; collection counts/summaries remain scoped.                                                                                             |
| Permitted nurse records self as performer; different unassigned/unpermitted performer submitted | Self-attribution succeeds; invalid selected performer is rejected. Prior attribution survives later role/permission changes and corrections.                        |
| Permission revoked after action hints or before an exact retry                                  | Submission/replay denied; no duplicate effects or private content in receipts. Role-only changes with equivalent grants do not invalidate access.                   |
| Closed encounter, stale revisions and concurrent transitions                                    | Existing state restrictions, post-closure follow-up, conflicts, immutable versions and idempotency behavior are preserved.                                          |

Run focused tests for order policy/service, report policy/service, repository access and HTTP authorization. Identify coverage that requires the backend integration environment and report it separately; unit checks do not establish deployed readiness.

## Frontend pickup and rollout

The frontend previously contained explicit role checks in `apps/tenant/src/lib/utils/investigations.ts`, including laboratory access, private reports, clinical worklists and actions. Local alignment completed on 24 December 2026 removes those gates and updates the authorization tests using the backend-generated permission-access contract. See the [delivery notes](investigations-frontend-slices.md) for current verification boundaries.

After the updated contract is delivered, remove investigation role-code gates from navigation, request enablement, private-report loading and mutation submission. Keep effective permission checks, source-branch/session isolation, server actions and lifecycle guards. Replace role-required copy and update the affected tests and [delivery notes](investigations-frontend-slices.md). Do not hand-edit OpenAPI to claim an undelivered backend policy.

Backend handback must include the exported contract, changed authorization/reason semantics, validation results, any migration/seed requirement and deployed status. Resume live synthetic-patient QA after coordinated backend/frontend delivery and explicit test-account permission setup. Catalogue readiness and staging database connectivity remain separate setup tasks; this policy change alone does not establish either.
