# Clinical access and vitals history: backend recommendation

Project baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md). This handoff records vitals-specific delivery and verification; the baseline governs ownership, shared-history design and branch operations for future features.

Date: 2 December 2026  
Status: API contract delivered and frontend integrated on 2 December 2026. The practitioner grant is now effective; populated patient history is verified through the API and frontend. Supersedes the earlier branch-only history recommendation.

## Updated contract and integration evidence

Reviewed `.docs/openapi.json` at SHA-256 `1dcf698a4a257f0079489f546234d79d81d5e36d962e3d036c4bc20ebd87ef86`. It documents `GET /api/v1/patients/{patient_uid}/vitals` with all four requested permissions, optional branch filtering, offset pagination and tenant-wide reads without a selected token branch or branch-management permission. `PatientVitalsItem` adds nullable encounter number, originating branch UID/name/timezone, and nullable performer summary. Branch name/timezone may be unavailable; the frontend explicitly labels UTC fallback.

The patient profile now has a permission-gated Vitals tab using the dedicated history collection, scoped fetch-key factory and TanStack `createQuery`. Reads are cached for 30 seconds and reject mismatched tenant/patient/link/branch context or changed viewer/session/access. Reading cards, local skeletons and shared empty/error states are reused. Pagination is supported; this first UI shows all branches without a branch filter control or branch-directory request. The hook supports the API’s optional branch filter. Saving encounter vitals invalidates both encounter readings and that patient’s history. History entries do not grant or link to full cross-branch encounter details.

Validation: 53 focused tests pass, targeted ESLint passes, and Svelte check reports zero errors/warnings. Tests cover each required history grant, branch-independent reads, cancellation, scope mismatches, changed-session responses, optional branch narrowing, cache isolation, patient-tab gating and compiled component JavaScript.

Live verification, refreshed after backend permission seeding: a fresh practitioner login now has all four required permissions. Patient history returns 200 with the three existing synthetic reading sets for CAR/SRH-LOK/5, and the patient-profile Vitals tab visibly renders all three with source branch/encounter, timezone, measurement units and recorder attribution. Receptionist history still returns 403. Offset pagination returns the expected second reading and total of three; filtering by the fixture's originating branch preserves the three rows and total; an unknown branch UUID returns 404. The contract hash is unchanged from the preceding review, so no further frontend contract change was needed. No permission grants or database records were changed by this verification.

The previous missing-grant blocker is resolved locally. Remaining verification: history populated from two different branches for a reader without branch-management access, filter exclusion/totals across those branches, no-selected-token-branch reads, cross-tenant isolation, closed-encounter history, and FHIR validation. The current fixture contains readings from one branch only, so this smoke test does not establish those cases. Existing 53-test/type/lint results remain the latest automated evidence; application code was unchanged during this follow-up.

The requirements below remain the acceptance reference. Proposed route/permission names now match the published contract; publication alone does not establish runtime success.

## Revised decision

Vitals belong to the patient within the tenant. Each saved reading retains its originating branch and encounter. Authorized clinical users should be able to review that patient's vitals across branches of the same tenant without receiving branch-management powers.

This replaces the earlier recommendation to limit combined patient history to one branch. The currently published encounter-scoped endpoints remain usable; tenant-wide history needs a new backend contract and authorization path. Tenant-wide history does not grant access to full encounter details, other patients, other tenants or external hospitals.

| Concern                             | Revised recommendation                                                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data ownership and isolation        | Authenticated tenant and its patient relationship. A shared global patient UID never grants cross-tenant access.                                                     |
| Practitioner worklist               | Use the existing primary-practitioner filter for My encounters. It is a filter, not a clinical-history boundary.                                                     |
| Patient vitals history              | Authorized clinical users can read this patient's readings across branches within the tenant. Branch filtering is optional.                                          |
| New vitals                          | Keep existing encounter/branch checks, `encounters.read` AND `vitals.create`, and `in_progress` eligibility. Authorized nurses need not be the primary practitioner. |
| Existing encounter Vitals tab       | Keep its currently published `encounters.read` AND `vitals.read` and branch checks. The new history collection provides a distinct tenant-scoped read path.          |
| Administrative actions              | Assignment, closure and branch management retain their separate permissions. None grants clinical history access by itself.                                          |
| Other tenants or external hospitals | No automatic access, including identity-matched patients. External sharing is outside this slice.                                                                    |

The current encounter-scoped vitals contract requires `branches.manage` for cross-branch operations, including when the token has no branch. Do not copy that requirement into the new patient-history endpoint or grant management permission to enable clinical reads. Do not remove branch checks from recording, eligibility or performer lookup.

This initial read policy is tenant-level clinical authorization, not enforcement of individual care-team membership. A history permission does not prove a treating relationship. Restricted-record and care-team policies need their own explicit design if introduced.

## Backend action now

Add the tenant-scoped history endpoint below. No endpoint replacement is necessary for the current encounter Vitals tab. Confirm the existing implementation enforces the published rules consistently on list, record, eligibility and performer lookup, using server-side tenant/branch/encounter resolution. Frontend filters and hidden actions must not provide security.

Keep receptionist permissions administrative: patient registration and encounter creation do not imply vitals read/create. Preserve explicit permission overrides and centrally managed permission seeding; do not introduce a feature-specific seeder or silently expand role grants.

Retain the audit distinction between authenticated recorder, actual measurement performer and encounter primary practitioner. They can be different people. Never infer the performer from encounter assignment. The current API deliberately leaves an omitted performer unknown; changing that meaning requires an explicit contract update.

Measurement time remains distinct from server recording time. The frontend can default routine measurement time to now and make delayed entry explicit while retaining the existing offset-aware timestamp and eligibility checks. A simpler form does not require removing these backend fields.

## Required addition: tenant-scoped patient vitals history

Add one collection; the frontend must not fetch every encounter and then every vitals list to assemble history.

Proposed route, not an existing contract:

`GET /api/v1/patients/{patient_uid}/vitals`

### Authorization

- Derive tenant identity from authentication. Resolve the patient through that tenant's patient relationship before reading observations. Do not accept a client-supplied tenant identity as authority.
- Proposed required permissions: `patients.read` AND `encounters.read` AND `vitals.read` AND a new explicit `vitals.read_tenant_history`. Publish the final permission name and semantics in OpenAPI. The new grant distinguishes tenant-wide clinical history from existing branch-level vitals reads and avoids silently broadening existing overrides.
- The new grant permits this patient's vitals across the tenant's branches. It does not require `branches.read`, `branches.manage`, `staff.read`, assignment to every originating branch or assignment as each encounter's primary practitioner. It does not authorize full cross-branch encounter reads or writes.
- Keep patient access restrictions effective. If existing patient lookup inherits a branch-only rule, provide a narrowly scoped patient authorization path for this operation; do not expose the wider patient directory to make the endpoint work.
- Integrate the new permission into central definitions, system-role matrix and the existing seeding flow. Grant it deliberately to treating practitioner/nursing roles after reviewing the actual role definitions. Do not grant it to reception or administrative roles solely because they manage branches. Preserve custom-role grants and explicit user overrides; blocking any required permission must deny access.
- Inspect repository/database scoping as well as endpoint guards. A branch RLS filter may currently hide other-branch readings. Implement a narrowly scoped, tenant-enforced read path; do not disable RLS globally, use super-admin bypass or relax branch policies for unrelated operations.
- Define missing-token-branch behavior explicitly: this read operation may work without a selected branch when tenant membership, patient access and all required permissions are valid. Encounter writes retain their existing branch requirements.

### Response and filters

- Default to this patient's readings across the authenticated tenant. Optional `branch_uid` only narrows the result; validate that the branch belongs to the tenant. It is not a mechanism for selecting another tenant.
- Reuse the saved reading representation with minimal encounter number/UID, branch UID/name/timezone, explicit units, measurement and recording times, recorder and performer attribution. Minimal context must not require directory privileges or expose unrelated encounter details.
- Use the standard response envelope and offset pagination; order by `measured_at DESC, uid DESC`. Compute totals and any summaries after tenant and patient authorization. An authorized patient with no readings returns an empty collection. Follow the established permission-denial/scoped-not-found convention without revealing inaccessible records.
- Include readings from closed encounters. Preserve partial sets and intentional repeats. Do not carry forward missing values, fabricate a complete latest set, change source readings or copy other-branch readings into the current encounter.
- Retain each measurement instant and originating branch timezone for accurate display. Do not label all readings using the current branch's local time without indicating that display convention.
- Preserve current append-only behavior. Correction support and entered-in-error summary rules remain separate work; do not invent correction data or statuses.
- Publish exact permissions, schemas, filter rules, error responses and populated multi-branch examples before frontend integration. Existing Observation mapping and FHIR validation requirements still apply.

The new endpoint is required for tenant-wide history; its absence does not prevent recording and reviewing vitals within an existing authorized encounter. No data migration is assumed: inspect existing tenant/patient/branch/encounter ownership and indexes first, and propose a migration only if the implementation needs one.

## Verification to complete before claiming access isolation

The local two-account test established practitioner read/create and receptionist rejection. It did not establish the following checks:

1. A practitioner can read a same-branch encounter assigned to another practitioner when the relevant permissions are present; My encounters filters do not change authorization.
2. An authorized nurse can record without being the primary practitioner; encounter-read alone cannot read or create vitals.
3. Direct requests with another tenant's patient, encounter or reading UID return no clinical data or existence-revealing summaries, even when a patient identity is shared.
4. The new history endpoint returns the patient's readings from two branches of the same tenant when all required grants are present, without `branches.manage` or assignment to the second branch. The optional branch filter narrows both rows and totals.
5. Missing or explicitly blocked tenant-history permission denies the new endpoint. Reception remains denied. Another tenant's patient/branch/encounter identifiers cannot reveal records, counts or metadata.
6. Existing encounter reads and writes retain their documented branch restrictions; tenant-history permission cannot authorize opening full cross-branch encounters, recording there, changing assignments or closing visits. Test database scope as well as endpoint scope.
7. A valid tenant-scoped clinical reader without a selected token branch follows the documented history policy; encounter writes still require their normal branch context.
8. Closed encounters remain readable to authorized users and reject ordinary new readings. Permission revocation is honored on subsequent requests, including retries.

Reuse existing authorization tests where available. Add coverage only for missing cases rather than rebuilding the access system.

## Later policy work

Individual care-team membership, restricted records, cross-branch access to other clinical record types, emergency access, corrections and external interoperability are separate design decisions. Tenant-wide sharing in this request covers patient vitals history only. Do not introduce them implicitly through an assigned-only filter or a history endpoint. Keep consent records, the patient activity timeline, NIN verification and global file uploads backlogged. Existing internal audit logging is distinct from a patient-facing activity timeline; retain it for clinical access and recording, without logging clinical payloads into generic application logs.

FHIR supplies data and security building blocks; it does not choose Cariva's role grants, branch boundaries or care-team rules. Existing Observation mapping and conformance evidence requirements remain in [the vitals handoff](encounter-vitals-backend-handoff.md).

Reference guidance: [FHIR R5 Security and Privacy](https://hl7.org/fhir/R5/secpriv-module.html) explains that FHIR does not mandate one security approach. [NHS direct-care confidentiality guidance](https://digital.nhs.uk/data-and-information/looking-after-information/data-security-and-information-governance/codes-of-practice-for-handling-information-in-health-and-care/a-guide-to-confidentiality-in-health-and-social-care/hscic-guide-to-confidentiality-references/section-7) describes sharing for direct care within legitimate relationships. These inform the distinction between clinical need and technical permissions; they are not a claim of Nigerian legal compliance or proof that the present branch-level policy enforces care relationships.

## Completed-encounter follow-up

On 2 December 2026, confirmed historical reads and `can_record=false` after encounter completion; a new recording against the earlier completed fixture was rejected with 409. A second realistic fictional fixture, Tosin Akinwale (CAR/SRH-LOK/6, ENC/2026/000003), was recorded and completed through the frontend. Its saved vitals remain visible after completion. Both supplied accounts are limited to Main branch, and the practitioner has one active branch assignment, so the live two-branch history scenario remains unverified. See the vitals handoff for fixture measurements and the form simplification.
