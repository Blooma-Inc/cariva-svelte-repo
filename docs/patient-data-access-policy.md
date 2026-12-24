# Patient data ownership and access policy

Decision: CARIVA-ACCESS-001\
Status: Accepted project baseline, revision 2\
Date: 11 December 2026

## Decision

Patients and their related records belong to the tenant. Branches identify where care is delivered and constrain branch operations and staff eligibility. Reading clinical data requires the applicable clinical permissions and any documented record restrictions. Administrative authority alone does not grant clinical access.

Apply this baseline to new features and reviews. Existing endpoints may have narrower access; identify and hand off those gaps rather than silently changing authorization in the frontend. This document records the agreed product policy, not a claim that every existing API already implements it.

| Concern                                | Baseline                                                                                                                                                                                                              |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient ownership                      | Resolve the patient through the authenticated tenant's patient relationship.                                                                                                                                          |
| Patient-related data ownership         | Retain tenant and patient ownership, plus originating branch/encounter where applicable. Branch provenance does not create a separate patient identity.                                                               |
| Patient history                        | Design permission-gated history within the tenant, spanning branches for the authorized data category. A branch filter narrows results. Branch assignment alone is not the default boundary for longitudinal history. |
| Clinical permissions                   | Grant access by the operation and data category. Patient-directory, encounter-administration and branch-management permissions do not substitute for clinical permissions.                                            |
| Restricted records                     | Explicit draft ownership, confidentiality and other record restrictions still apply. A vitals-history grant does not grant clinical notes or every other clinical category.                                           |
| Branch operations                      | Booking, encounter creation, care recording and staff selection use an authorized operational branch. An existing encounter's branch governs its writes, regardless of the currently displayed UI branch.             |
| Staff eligibility                      | Staff selected for a branch operation must be active and actively assigned to that operation's branch, with any additional published eligibility requirements.                                                        |
| Practitioner responsibility            | My encounters filters the worklist. Primary practitioner assignment is not, by itself, the clinical-history read boundary or a requirement that only that practitioner may record care.                               |
| Tenant administration without a branch | Tenant-level operations and explicitly authorized tenant-level clinical reads can work without a selected branch. Branch operations require an authorized branch context.                                             |
| Other tenants and external hospitals   | No automatic access or sharing, including identity-matched patients.                                                                                                                                                  |

The shared-history baseline does not automatically expose every encounter body or every category of clinical information. Publish each read operation's scope and permission requirements before widening access. Clinical exceptions must be explicit and documented; do not infer a new exception from the role name, branch assignment or absence of a selected branch.

## Investigations and laboratory authorization

Revision 2 records the approved decision of 11 December 2026: roles bundle default permissions; investigation and laboratory operations must not impose role-name/code allowlists in addition to effective permissions. This replaces the investigation-specific clinical/laboratory role eligibility requirement, including worklists, private report visibility, action hints, performer validation and retry authorization.

Require each operation's effective permissions, including explicit overrides, and retain active tenant staff, active source branch/assignment, existing operational branch authority, patient/tenant relationships, draft restrictions and lifecycle checks where applicable. Released-report and patient-history reads retain their tenant-wide scope. Administrative permissions and a laboratory role do not substitute for missing clinical/laboratory grants. Keep result recording, release, correction and clinical review separately authorized.

This revision does not automatically grant laboratory permissions to nurses or change staff roles/assignments. It does not change practitioner-selection rules or authorization in other clinical modules. See the [permission-based investigations backend handoff](investigations-permission-based-access-backend-handoff.md) for the exact endpoint matrix, performer policy and acceptance checks. Backend source and frontend alignment are implemented locally; deployment and live verification remain pending. This accepted policy is not a claim of deployed behavior.

## Staff selection and assignment

A receptionist authorized to select a practitioner while booking or creating an encounter may select only an eligible practitioner for that encounter/appointment branch. This does not authorize the receptionist to edit staff branch memberships, staff roles or permissions. Reassignment of an existing encounter requires its separately published permission.

The same eligibility checks apply to clinicians and administrators performing that operation. Cross-branch administrative authority may permit selecting an operational branch; it does not make an unassigned practitioner eligible in that branch. The server must reject a directly submitted out-of-branch staff UID even when the frontend normally hides that choice.

Keep the data-entry actor, responsible measurement performer, clinical-note author and primary practitioner distinct. Preserve server-derived attribution and source branch/encounter. Do not fill one identity from another without an explicit workflow contract.

## Enforcement and frontend behavior

- Derive tenant authority from authentication and validate patient/tenant/branch/encounter relationships on every request. Never use a global patient UID or a client-supplied tenant UID as proof of access.
- Apply authorization before database rows, totals, summaries and staff options are returned. Enforce the same boundaries in repository/RLS queries and direct mutations. UI filtering is not security.
- Keep tenant-wide clinical history independent of administrative `branches.manage`. Do not grant management permissions to solve a clinical-history requirement or bypass RLS globally.
- Require branch context only where the operation needs it. Missing branch context must not disable otherwise authorized tenant-level reads. Missing clinical permission must still deny access when the user is a tenant admin.
- Publish exact permission requirements, read scope, eligible staff, lifecycle rules and exceptions in OpenAPI. Keep grants in the central permission definitions/role matrix and existing seeding flow, preserving custom roles and explicit overrides.
- Gate navigation, requests and writes by the applicable permissions. Query keys include tenant, patient, filters and viewer/access identity; branch-scoped operations additionally include branch and encounter. Discard responses and drafts after relevant scope/session/access changes.
- Reuse the established UI and query patterns. Clinical errors must not render as empty records. Do not assemble tenant history by fetching every branch/encounter when a dedicated collection is needed.

## Delivery checks

For each affected feature, verify the authorized same-tenant history case, missing/blocked clinical permission, inaccessible patient, cross-tenant denial and filtered counts. For shared history, cover readings from multiple branches and a permitted reader without a selected branch or branch-management grant. For branch operations, reject invalid branch context and inactive/out-of-branch staff, including direct API calls. Record limitations when the available test accounts cannot exercise a scenario.

Use realistic fictional fixtures in local development, preserve existing patient records and complete newly created test encounters after verification. Do not broaden account grants or staff memberships merely to make a smoke test pass.

## Current delivery boundaries

Tenant-wide patient vitals history has its own published permission, `vitals.read_tenant_history`, in addition to `patients.read`, `encounters.read` and `vitals.read`. Encounter-specific reads and writes retain their existing published branch rules. The clinical-notes handoff is a proposed initial encounter-scoped delivery; it does not establish tenant-wide note access. Draft privacy is a separate restriction. These delivery boundaries must be distinguished from the ownership and history-design baseline above.

Patient allergy history uses `patients.read` plus `allergies.read` across the tenant, independently of a selected branch or encounter-read grant. Allergy writes and full-list reviews use the authorized open encounter and their specific create/update/review permissions. The source branch remains provenance rather than a separate allergy history boundary.

Feature handoffs: [clinical access and vitals history](clinical-access-backend-handoff.md), [encounter vitals](encounter-vitals-backend-handoff.md), [clinical notes](encounter-clinical-notes-backend-handoff.md), [patient allergies](patient-allergies-backend-handoff.md).

## Revision process

Treat this decision as settled for routine implementation. Reopen it when a concrete clinical workflow, tenant structure or access requirement exposes a limitation. Record the proposed change, reason, affected permissions/endpoints/data, compatibility or migration work and acceptance checks. Review the change with the project owner, then increment this revision and align affected handoffs, OpenAPI, central grants and tests. A feature-specific assumption must not silently replace this baseline.
