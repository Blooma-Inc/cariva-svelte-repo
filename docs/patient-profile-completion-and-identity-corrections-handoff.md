# Backend handoff: patient profile completion and shared identity corrections

Date: 30 November 2026

## Goal

Let facility staff complete routine patient details after registration, while corrections to shared patient identity are reviewed and applied through Cariva’s internal platform app.

The current OpenAPI exposes patient search, duplicate checking, registration, linking and detail reads. It does not expose profile updates or identity-correction requests. The existing backend review also establishes that supplemental rows are currently global. The ownership model and endpoints below are proposed changes, not an existing API contract.

## Agreed workflow

1. A receptionist can register a patient quickly, then complete available contact, address, emergency-contact, next-of-kin and insurance information in the tenant patient profile.
2. Tenant users cannot directly change the shared identity. They submit a correction request with proposed changes and a reason.
3. An authorized internal administrator reviews the request in the platform app and approves or rejects it.
4. Approval applies the correction and records the decision atomically. Rejection leaves identity unchanged. The requesting facility can see the outcome without receiving another facility’s information.
5. Registration does not need to wait for unrelated profile completion. Existing appointments and encounters retain their patient identity/link references.

Consent records and the consolidated patient activity timeline remain backlogged. The operational audit required for these mutations is part of this feature; it does not require implementing that timeline UI.

## Ownership boundary

| Data                                                                          | Proposed owner and editing workflow                                                                                                                                          |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First name, last name, other name, DOB, administrative gender, NIN identifier | Global identity. Internal platform correction only; tenant users can request a correction.                                                                                   |
| Contact details, home addresses, emergency contacts, next of kin, insurance   | Tenant patient profile. Authorized facility staff can add or edit within their tenant. No implicit write to globally shared rows.                                            |
| Nationality, state/LGA of origin, religion, occupation, education             | Propose recording these in the tenant profile too. Confirm this policy before implementation; do not leave their edit scope ambiguous.                                       |
| Tenant patient number, imported number, registration source and link metadata | Retain existing ownership and number-allocation rules. Exclude them from the general profile edit payload. Any future number correction requires a separate explicit policy. |
| Appointments, encounters, admissions and clinical documentation               | Retain their existing operational ownership and permissions. Profile editing must not mutate them.                                                                           |

Tenant profile ownership is tenant-wide, consistent with current patient visibility across that tenant’s branches. A receptionist should use their current tenant context without a branch selector or branch-directory permission. If a different branch restriction is required, specify it explicitly before implementation.

### Required storage and migration decision

The current contact/address/insurance/contact-person rows are global and have no tenant ownership column. Do not simply expose a PATCH endpoint over those rows under tenant credentials.

Please define the target model, preferably supplemental records associated with the tenant patient link, with tenant ownership enforceable in authorization and RLS. Update both registration writes and profile reads to use the same ownership model; fixing only the new update endpoint would leave full registration writing shared data.

For existing rows:

- Determine whether reliable registration provenance establishes which tenant supplied each value.
- Do not copy all global supplemental rows into every linked tenant or infer ownership from who views them first.
- Where ownership is uncertain, use an explicit reviewed migration/reconciliation policy. Document transitional read behavior and field provenance; do not silently turn legacy shared values into editable tenant-owned data.
- Preserve historical information and audit attribution. Do not delete or overwrite legacy rows merely to complete the migration.
- Specify the rollout and response compatibility plan so an existing tenant cannot accidentally lose its profile data or gain another tenant’s supplemental details.

## Workflow A: complete and edit the tenant profile

### Behavior

- Read the patient’s current tenant profile, including stable identifiers for editable supplemental records and a concurrency version.
- Add, amend, clear or deactivate supported supplemental data without creating another patient identity or tenant link.
- Preserve missing information as absent/null according to the agreed contract. The frontend displays a hyphen for missing values.
- Omitted PATCH fields remain unchanged. Explicit null clears a nullable value. Define whether empty strings normalize to null. Collections must not be silently replaced by a partial submission.
- Establish one explicit approach for collections: record-level operations or documented aggregate updates with stable record IDs. Validate that every submitted record belongs to the current tenant link.
- Maintain at most one primary contact, one current address and one primary insurance record within the relevant tenant profile; changing the designation must be atomic. Empty collections remain valid.
- Retain the currently supported emergency-contact slots/priorities unless an expanded contract is explicitly agreed. Do not infer legal guardianship or authority to consent from next-of-kin relationship data.
- Insurance entries record supplied information. Do not mark coverage as verified merely because a provider or policy number is saved.
- Save validation, profile changes and an audit event in one transaction. Reject stale edits with a structured conflict so the client can reload and review differences.

### Scope and permissions

Require an active patient link to the token’s tenant, patient read access, and a narrowly defined tenant profile update permission. Do not authorize identity corrections, registry-wide editing, tenant-link creation, patient-number changes or clinical actions through that permission.

A proposed permission is `patients.profile.update`. The existing `patients.update` grant is not evidence that this narrower behavior is implemented or approved for every current holder. Confirm whether to introduce the dedicated permission or redefine the existing grant, then explicitly review and seed the intended role matrix. Receptionist access should be decided in that matrix, not hard-coded by role in the frontend.

## Workflow B: shared identity correction

### Request from the tenant app

An authorized user viewing a patient linked to their tenant can propose changes to the approved identity fields. Require:

- Patient UID and the relevant identity version/base revision.
- Proposed changed fields only, validated against the identity schema.
- A meaningful reason for the correction.
- Server-derived requesting tenant, actor and timestamps.
- Optional verification method/reference or supporting evidence under an agreed evidence policy. Do not make an unsupported upload workflow mandatory for the initial release.

A request does not change the patient identity. Requests cannot be used to search arbitrary global patient UIDs or establish a tenant link. Tenant users see only requests from their own tenant, their permitted patient context and the permitted decision information. Show the tenant’s own proposed changes as pending, separately from the current effective identity; do not treat them as already applied.

### Internal platform review

Authorized internal staff need a paginated queue, filters by status/date, request details, current identity, proposed changes, request reason, and permitted verification context.

- Authenticate internal staff through the platform authentication context and enforce dedicated platform permissions. A tenant administrator is not an internal platform administrator.
- Read current identity again at review time and show an explicit before/after diff.
- Require a decision reason, especially for rejection or any administrator amendment to the proposal.
- Approval requires explicit confirmation of the exact change set. If the administrator changes the proposal, retain both the originally requested and final applied values.
- Apply the approved values, update the identity version, write the audit event and finalize the request in one transaction.
- Rejection records the reason and leaves identity unchanged.
- Already-decided requests cannot be applied again. Concurrent reviewers must not produce two different decisions or repeated writes.
- Where internal staff identify a correction without a tenant request, use the same reviewed correction/audit mechanism with an internal origin and mandatory reason. Do not add an unrestricted generic patient edit endpoint as a shortcut.

### Duplicate and identifier safeguards

- Recheck global identifier conflicts before applying an NIN correction, using the same normalization, encryption, lookup hash and active-identifier uniqueness rules as registration.
- Matching confidence or a staff attestation is not external NIN verification. Keep verification status explicit; a correction must not automatically mark an identifier verified.
- Name/DOB changes that create demographic similarity must trigger the agreed review behavior, not an automatic merge or a uniqueness rule that blocks distinct people.
- Keep the patient UID and existing tenant-link UIDs stable for a correction. Patient merging, splitting or reassignment of clinical records is out of scope.
- If identity changed after the request was submitted, flag the stale base and require renewed review against the current version. Never overwrite intervening corrections silently.
- Return identifiers and safe conflict details without exposing another patient’s profile or another tenant’s records.

### Request lifecycle

Proposed states: `pending`, `approved`, `rejected`, `cancelled`.

Approval means the correction was successfully applied; no separate approved-but-not-applied state is proposed. Define cancellation rules for the requesting tenant, and require a new request or an explicitly versioned amendment for substantive changes. Retain previous decisions and proposals rather than overwriting history.

For multiple pending requests on the same identity, define duplicate detection and stale-request handling. Resolving one request must not automatically approve another tenant’s proposal or expose its contents.

## Proposed API surface

Paths are relative to `/api/v1`. Endpoint names and permission names below are proposals to align with existing backend conventions before implementation.

| Endpoint                                                                         | Purpose                                                                                                                    | Authorization scope                                                          |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /patients/{patient_uid}`                                                    | Return effective identity and current-tenant supplemental profile, with record IDs/version metadata and permitted actions. | Existing `patients.read`, active current-tenant link.                        |
| `PATCH /patients/{patient_uid}/profile`                                          | Complete/update permitted tenant profile fields using the agreed collection and concurrency contract.                      | Patient read plus tenant profile update permission.                          |
| `POST /patients/{patient_uid}/identity-correction-requests`                      | Submit proposed identity corrections and reason.                                                                           | Linked patient, patient read plus a dedicated request-create permission.     |
| `GET /patients/{patient_uid}/identity-correction-requests`                       | List this tenant’s permitted requests and outcomes for the patient.                                                        | Patient read plus a dedicated request-read permission.                       |
| `POST /patients/{patient_uid}/identity-correction-requests/{request_uid}/cancel` | Cancel an eligible pending request.                                                                                        | Current-tenant request scope plus the agreed cancellation permission/policy. |
| `GET /platform/patient-identity-corrections`                                     | Internal review queue.                                                                                                     | Platform authentication and dedicated platform correction-read permission.   |
| `GET /platform/patient-identity-corrections/{request_uid}`                       | Review request, current identity, proposal and permitted evidence.                                                         | Same internal read scope.                                                    |
| `POST /platform/patient-identity-corrections/{request_uid}/approve`              | Apply the exact reviewed correction and finalize the request atomically.                                                   | Platform authentication and dedicated correction-review permission.          |
| `POST /platform/patient-identity-corrections/{request_uid}/reject`               | Record rejection and decision reason.                                                                                      | Same internal review scope.                                                  |

Choose whether record-level supplemental endpoints are preferable to the aggregate PATCH above. Whichever shape is chosen, document add/update/remove semantics, stable IDs, primary flags and version conflicts precisely. Approval/rejection and retry behavior must be deterministic; do not expose unconstrained arbitrary status updates.

Provide a dedicated internal-origin request creation operation if direct internal correction is included in the first release. Do not use a tenant endpoint with an invented tenant context for that purpose.

## Response, audit and frontend requirements

- Return the canonical updated profile or correction request, its UID, revision, status and server timestamps. Include safe permitted actions when useful for lifecycle controls.
- Choose one concurrency contract, such as an expected revision or ETag/If-Match, and document it for profile updates and correction decisions.
- Use predictable structured validation, permission, not-found, stale-version, identifier-conflict and already-decided errors. Do not return generic HTTP 500 for known workflow conflicts.
- Audit actor, actor type, tenant/request origin where applicable, action, affected patient/link, changed fields, before/after information, reasons and timestamps. Restrict access to audit/evidence records.
- Keep NIN values and sensitive evidence out of ordinary logs, broad list responses, toasts and unrelated audit viewers. Define masked representations and authorized access to protected details.
- Corrections affect every tenant using the shared identity. Define how existing patient caches/versions are refreshed so another facility does not continue displaying stale identity indefinitely. Do not disclose which other tenants use that identity to the requester.
- Profile completion affects only the current tenant. Return only that tenant’s supplemental details, including after linking a global identity that already exists elsewhere.
- Include permission descriptions and accurate request/response/error examples in OpenAPI.

The tenant app will expose Edit profile for permitted supplemental fields and Request identity correction for global fields. The platform app will provide the internal queue and review/apply actions. Neither UI should infer authorization solely from role names or a button being hidden.

## Acceptance criteria

1. After quick registration, an authorized receptionist can add contact/address/emergency-contact/insurance information without creating a second identity or tenant link.
2. Supplemental edits in tenant A do not change tenant B’s profile, and cross-tenant supplemental record IDs are rejected.
3. Full registration, later completion, profile reads and linking all obey the same approved supplemental ownership model.
4. A tenant user cannot directly change global name, DOB, gender or NIN through any profile endpoint, including injected extra fields.
5. An identity-correction request leaves the effective identity unchanged until an authorized internal reviewer approves it.
6. Tenant administrators cannot use internal correction endpoints with tenant credentials or tenant-only grants.
7. Approval applies exactly once with a complete audit event; rejection changes no identity fields. Competing reviewers and stale versions receive recoverable conflicts.
8. Conflicting NIN corrections do not create duplicate active identifiers, silently merge patients or reassign clinical records.
9. Omitted fields, explicit nulls, collection changes and primary/current flags behave as documented; partial edits do not delete unrelated data.
10. Legacy supplemental migration preserves data and does not copy uncertain-provenance information into every tenant. Verify with database-backed authorization/RLS tests.
11. Validation failure and transaction rollback leave both records and request status consistent. Retrying an uncertain decision does not apply it twice.
12. Missing/revoked permissions, deleted links and out-of-scope patients are rejected on reads and writes. Cache refresh does not reveal another tenant’s requests or profile.

## Requested backend deliverables and sequence

1. Agree and document ownership, legacy-data migration, role/permission grants, identity-verification/evidence policy and revision semantics.
2. Implement tenant profile completion with matching registration/read behavior, explicit collection operations and database-backed tenant-isolation coverage.
3. Implement tenant correction requests and internal platform review/apply, with stale-version, identifier-conflict, audit and retry tests.
4. Update OpenAPI and provide migration/permission-seed/deployment instructions before frontend integration. Distinguish tested implementation from outstanding deployment verification.

Photo upload, referral capture, preferred names, work addresses, expanded insurance subscriber data, legal guardianship, patient merging and unidentified-emergency identity support are separate follow-ups unless explicitly reprioritized. Do not expand the general profile PATCH to cover them implicitly.

## Frontend integration — 30 November 2026

Implemented against the updated local OpenAPI contract:

- Patient details exposes **Update details** for `patients.read` plus `patients.profile.update`. The sheet fetches the current tenant profile, edits one record at a time with stable record IDs, and preserves the revision captured when editing starts. Add/update/remove operations leave unrelated records untouched. Legacy reconciliation is surfaced.
- **Request identity correction** requires `patients.read` plus `patient_corrections.create`. Staff choose the identity fields to propose, supply a reason and verification context, and submit at the reviewed identity revision. The effective identity is not patched from the tenant app.
- The patient’s **Identity corrections** tab requires `patients.read` plus `patient_corrections.read`. It lists this tenant’s requests and allows cancellation only with the cancellation permission and the server’s allowed action.
- The platform **Patient → Requests** queue requires platform authentication and `platform_patient_corrections.read`. Approval/rejection additionally requires `platform_patient_corrections.review` and the corresponding server action. Protected detail is held only in the mounted review store and cleared on disposal/access loss; it is not put into the shared query cache. NIN is concealed until explicitly revealed for review.
- Decisions re-fetch and compare the reviewed revision, opaque proposal hash, identity revision and candidate IDs before submission. Approval requires acknowledgement of all supplied demographic candidate IDs. The API currently supplies candidate IDs rather than candidate identity detail; reviewers need authorised source records to assess those matches.
- UUID request keys support retrying uncertain submissions. Conflicts require reloading and reviewing; the frontend does not silently rebase a stale edit or decision.

Authenticated smoke testing remains necessary in the target environment with the new grants seeded: profile changes after quick registration, stale edits from two tabs, tenant isolation, request submission/cancellation, platform approval/rejection, conflicting NIN and competing reviewers. Frontend unit tests exercise scope/action checks, revision/hash conflicts, payload selection and retry keys. Database migration, RLS, audit persistence and backend transaction behavior remain backend verification responsibilities.
