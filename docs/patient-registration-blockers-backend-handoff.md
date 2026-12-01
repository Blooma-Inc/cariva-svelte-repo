# Backend handoff: stabilise quick patient registration

Date: 29 November 2026

## Goal

Allow a receptionist to identify a returning patient, link an existing Cariva identity to their tenant, or register a new patient reliably, then continue to booking or an encounter.

This handoff follows the backend registration review. That review identified implementation defects using source inspection and database-free probes; deployed permissions, PostgreSQL rollback/concurrency, and live RLS still require verification. The items below are requested changes, not claims about an already available contract.

## Agreed product behavior

- Identity-only registration is a valid quick-registration path for routine walk-ins and check-ups. Contact, address, next-of-kin, emergency-contact and insurance sections must not become mandatory to book or start an encounter.
- Patient identity is global to Cariva; registration creates a tenant-specific link and patient number. Operational appointments, encounters and admissions remain separate branch-scoped actions.
- Candidate links must describe the current tenant only. Both an empty array and null currently mean no current-tenant link. The frontend will show Register with this facility for an unlinked candidate, and View patient for a linked candidate.
- Registration/linking must not automatically create an appointment, encounter or admission.
- Keep registry search and registration as separate permissions. Do not grant branch-directory or branch-management access merely to enable registration.

## Scope and implementation sequence

### 1. Restore working duplicate responses and candidate dismissal

Repair the possible-match response constructor: use the required patient `uid`, `created_at`, and `updated_at` fields. Return valid candidates for the existing demographic matching path.

Repair the dismissal repository call to use its actual argument name. Preserve the authenticated actor. A non-empty dismissal list must not cause a keyword-argument failure.

For this first repair, retain the current success envelopes. Do not silently change response data from boolean to object.

Acceptance criteria:

- No-match, confirmed-match and possible-match checks return valid documented responses.
- Possible matches work whether or not the candidate is linked to the current tenant.
- Empty and non-empty dismissal lists no longer cause the reported constructor/call failures.
- Candidate responses contain no other tenant's link metadata.
- The ambiguous response with no displayed candidates is documented explicitly; it must not be interpreted by a client as no match.

### 2. Make quick-registration permissions usable for receptionists

Update the explicit role-permission matrix so the intended default receptionist has `patients.read`, `patient.registry_search`, and `patient.register`. Retain separate appointment/encounter permissions for subsequent operations. Seed through the established environment-specific process; a matrix edit alone does not update deployed grants.

Acceptance criteria:

- A default receptionist can list/read tenant patients, check duplicates, and register or link a patient.
- A read-only user cannot register/link or search the global registry without the respective grants.
- A user with only `patient.register` is still denied registry search; do not implicitly merge the permissions.
- Requests continue to validate tenant scope and applicable operation permissions on the server.
- The rollout notes identify which permission seed must run and whether existing sessions require a permission refresh.

### 3. Repair identifier matching and prevent unsafe duplicate creation

Use one normalization and lookup-hash implementation for NIN storage, duplicate checks and registration prechecks. Do not treat a matching unverified identifier as independently verified identity.

Audit existing duplicate active identifier hashes before adding a database constraint. Do not delete or automatically merge patient identities to make a migration pass. Report collisions for explicit resolution. Agree how soft-deleted identifiers/patients participate in uniqueness.

Make identifier-based creation safe under concurrent requests, with database enforcement consistent with the agreed identifier policy and predictable conflict responses. Demographic similarity alone must not become a hard uniqueness constraint: distinct patients can share names, DOB and gender.

Acceptance criteria:

- The same normalized NIN resolves consistently across check-existing and registration.
- A conflicting NIN/bio combination is handled explicitly rather than silently creating or linking the wrong identity.
- Two concurrent requests cannot create two active patient identities for the same NIN under the agreed uniqueness policy.
- No-NIN patients remain supported; matching demographics alone do not prove that two people are the same person.
- A typo or unknown NIN does not silently bypass all duplicate review. Document the agreed fallback or warning behavior.
- No raw NIN is introduced into logs or error responses during the repair.

### 4. Agree and enforce duplicate decisions

Before implementing new override behavior, provide an outcome/action matrix for:

| Result                                              | Required client outcome                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| No candidates                                       | Allow new registration, subject to a server recheck.                                                   |
| Candidate linked to this tenant                     | Open the existing tenant patient after staff identify the correct person.                              |
| Candidate not linked here                           | Allow the approved identity-confirmation and tenant-linking flow.                                      |
| Possible candidates                                 | Require explicit review; allow distinct-person registration only through the agreed dismissal process. |
| Ambiguous with no candidates                        | Return a recoverable refine-search or escalation path; do not silently create or retry forever.        |
| Conflicting identifier and biographical information | Explain the conflict and the permitted correction/escalation path.                                     |

The backend review reports that `dismissed_candidate_uids` and `was_ambiguous_check` are currently trusted client claims. Define the verification policy before relying on them. Bind or revalidate decisions on submission using the authenticated actor and tenant; validate candidate identifiers, and capture a dismissal reason where the agreed process requires one. A preceding client check must not be the sole duplicate safeguard.

Acceptance criteria:

- Skipping, manipulating or replaying the client check does not bypass the agreed server decision rules.
- A stale decision produces a documented response instructing the client to review current candidates again.
- Distinct people with identical demographics have an explicit authorized path to registration.
- Linking an arbitrary patient UID follows an explicitly agreed identity-confirmation policy; possession of a candidate UID alone is not treated as proof of identity.
- New safeguards retain the existing permission separation and do not expose other tenants' records.

### 5. Make writes and retry recovery predictable

Move transaction ownership to the registration/linking service boundary so nested writes and counter/link creation have one explicit commit/rollback outcome. Helpers should not commit midway through the operation.

Define retry recovery for concurrent linking and network timeout after commit. Repeated successful operations should resolve to the canonical result, rather than create another identity or return an unclassified database error. For no-NIN registration, agree a scoped idempotency mechanism or equivalent retry-safe contract; do not deduplicate distinct patients solely by matching demographics.

Acceptance criteria:

- Injected failures before commit leave no orphan identity, supplemental rows or tenant link from the failed operation.
- Counter and patient-number behavior on rollback is documented; number uniqueness is verified under concurrent registration.
- Concurrent link attempts produce one tenant link and a documented, recoverable result for both callers.
- Retrying after an ambiguous network timeout can recover the committed patient/link safely.
- Known uniqueness and validation failures use the standard structured error envelope, not generic HTTP 500 responses.
- Integration tests verify persistence and concurrency against a disposable PostgreSQL database with the application role/RLS configuration.

### 6. Align minimum validation and returning-patient lookup

- Enforce non-empty trimmed first/last names, documented length limits, and rejection of future DOBs. Other name and NIN remain optional. Define null/blank normalization consistently.
- Do not fabricate DOB, names or gender for unidentified patients. Unknown/estimated identity support is a separate follow-up requiring an explicit contract.
- Correct emergency-contact priority bounds. Reconcile payload defaults with the service's section-based priorities and roles.
- Align nullable phone payloads with storage constraints, and required versus optional supplemental keys. Optional sections must remain optional; supplying one must not trigger contradictory validation or an avoidable integrity failure.
- Exclude soft-deleted patients/links from applicable search/list/link flows consistently.
- Make tenant list ordering stable with a unique tie-breaker. Include patient numbers in `q` search, or explicitly document that the client must use the dedicated patient-number filter. Resolve the accepted-but-ignored NIN filter.

Acceptance criteria:

- A minimal valid identity can be registered and used immediately in authorized booking/encounter flows.
- No middle name and no NIN are valid cases.
- Whitespace-only required names, invalid enums and future DOBs fail with field-level validation details.
- Intended emergency-contact priorities can be submitted successfully; the contract has no mutually exclusive bounds.
- Valid optional data can be persisted without schema/storage disagreement.
- Returning-patient lookup, soft-delete exclusions, and page ordering have regression coverage.

## Success response and compatibility decision

The current registration/linking endpoints return boolean `data`. That does not let the frontend reliably continue to the resulting patient profile without an additional lookup.

Please agree a compatible rollout for a result containing:

```json
{
  "patient_uid": "<patient identity UID>",
  "patient_tenant_link_uid": "<current tenant link UID>",
  "patient_no": "<tenant patient number>",
  "outcome": "created"
}
```

Proposed outcomes are `created`, `linked`, and `already_linked`. They are not implemented contract values yet. Choose an explicit compatibility strategy before replacing the boolean response; document how retries and existing clients behave. Return only current-tenant identifiers and metadata.

## Backend deliverables for frontend integration

1. Updated OpenAPI schemas and examples reflecting implemented behavior, including duplicate outcomes, nullable link arrays, optional data, permissions and error responses.
2. The approved duplicate/linking decision matrix and identifier-conflict policy.
3. Agreed registration/linking success result and compatibility rollout, including retry/idempotency behavior.
4. Passing regression tests for the reported failures, plus database-backed transaction, concurrency, soft-delete and tenant-isolation tests. Distinguish local test results from deployed verification.
5. Migration/data-collision report, permission-seed instructions and deployment notes as applicable.

Frontend work will then repair search and profile navigation, check current-tenant links explicitly, align permission/session guards and validation, implement explicit candidate review, and continue from success to the correct patient. Frontend defects do not require permission widening on backend endpoints.

## Separate follow-up work

- Full registration UI and later profile completion/update endpoints, after deciding who may change globally shared demographics and whether tenant-specific overrides are needed.
- Unidentified emergency patients, estimated/unknown DOB and other unknown-identity cases.
- Consent records and the consolidated patient activity timeline remain backlogged.

These follow-ups should not delay repairing the existing quick-registration blockers, and they must not be represented as already supported.
