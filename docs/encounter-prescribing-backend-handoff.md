# Encounter medication prescribing: backend handoff

Date: 4 December 2026  
Status: Proposed first slice; contract review complete, backend delivery and frontend implementation pending.

Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md). Prescriptions belong to the tenant and patient, retaining their source branch and encounter. This proposal does not change the accepted access baseline.

## Current delivery and gaps

Reviewed the repository's `.docs/openapi.json` at SHA-256 `fab4ebfdf015e14ba33c67118a0c2bd08494b74d58bf3ecb25490218f9e0eee3`, encounter workspace, allergy types/requests/components and permission constants. This is a local contract and source review, not a live backend or database audit.

| Area                 | Evidence and gap                                                                                                                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Medication catalogue | No drug/medication catalogue paths or schemas in the API export; no catalogue integration or data file found in the frontend. The earlier allergy handoff mentions `drug_reference` as a possible backend source, but its schema, contents, provenance, release, licence and suitability have not been verified. |
| Prescribing          | No prescription paths or schemas in the export. No encounter prescribing UI is implemented. Confirm unpublished backend models before creating a second model.                                                                                                                                                   |
| Permissions          | Frontend constants contain `medications.create/read/update/delete/manage`. They do not establish prescription semantics, backend grants, prescriber eligibility or an API.                                                                                                                                       |
| Allergies            | Patient-level list/detail/history/review reads and encounter-scoped writes/reviews are published. Reads require `patients.read` AND `allergies.read`, across the tenant without branch selection. Entries are text-only; they cannot support reliable automated medication matching.                             |
| Existing UI          | Encounter details already show an allergy summary and a separate full allergy tab. The summary previews only three risks; it is insufficient as the complete prescribing review. Reuse allergy content and queries inside the prescribing editor.                                                                |

The backend must first inspect the actual catalogue and publish representative fictional/example search results and its data dictionary. A table name alone is not evidence that selectable prescribing products exist.

## Scope and encounter flow

1. Open a permission-gated **Prescriptions** tab in the existing encounter workspace. List saved orders, including cancelled orders, with medication, regimen, prescriber, recorded time and status. Completed encounters remain readable.
2. Choose **Prescribe medication**. Keep the patient and encounter identity visible. Load patient allergy information independently of catalogue search; show all current risks through bounded pagination, with access to historical entries and reaction details.
3. Search the catalogue by generic name, brand or published code. Results distinguish ingredient, strength, dosage form and product identity. Select one unambiguous product; do not silently choose the first result or synthesize a product from a typed name.
4. Enter dose and unit, route, frequency, duration and patient instructions. Review the exact product and complete regimen alongside allergies before selecting **Save prescription**. One submission creates one order; there is no server draft/signing or multi-item batch in this slice.
5. Return to the encounter list after the authoritative receipt. **Cancel prescription** requires a reason and confirmation, preserving the original order and showing who cancelled it and when.

A saved prescription records an instruction to supply/use medication. It does not assert that the patient obtained, started, adhered to or stopped taking it. Do not create or update a current-medication list from this flow. Encounter completion and elapsed duration do not prove treatment completion. Cancellation withdraws the order; it does not document administration or patient cessation.

Dispensing, stock, administration, reconciliation/current medications, repeats/refills, tapering or complex regimens, printing/e-prescription transmission and automated interaction/allergy checking remain separate slices. Do not label this workflow as supporting those capabilities. No diagnosis selection is required for the first slice.

## Catalogue contract required

Proposed path: `GET /api/v1/medication-catalogue`, with literal `q`, bounded `limit`/`offset`, deterministic ordering and filtered totals. Publish search minimum length, matching rules and maximum lengths. Return active/selectable records by default and support exact retrieval by UID for selection validation.

Each selectable result needs a stable UID, source system and source identifier, source release/version where available, display name, ingredient names, product strength with units, dosage form, optional brand, and active/selectable status. Publish whether entries identify ingredients, clinical products or branded products. If the source contains only ingredient names or ambiguous free text, catalogue normalization is a blocker for product-level selection; do not invent missing strengths, routes or codes.

Publish route and dose/duration unit options, including stable values and display labels. Do not infer a prescribed dose from product strength. The catalogue may describe compatible forms/routes but must not supply an unverified recommended regimen. Do not use diagnosis codes as medication identifiers or claim a terminology mapping without evidence.

Validate catalogue UID/version and selectability on creation, including concurrent catalogue updates. Snapshot the chosen product identity, names, ingredients, strength, form and source coding/version into the saved order. Later renaming, retirement or catalogue reloads must not rewrite historical prescriptions. No free-text medication fallback in this proposed slice; a missing product returns an honest no-results state.

## Proposed API and authorization

Paths below are relative to `/api/v1`. Names and permissions are proposals, not delivered contracts. Prefer an established equivalent backend model if present, then publish its exact mapping. Keep prescribing authority separate from pharmacy inventory and medication reconciliation.

| Operation             | Proposed endpoint                                                                              | Required permissions                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Search/get catalogue  | `GET /medication-catalogue` and `GET /medication-catalogue/{medication_uid}`                   | `prescriptions.read`                                                                                           |
| List encounter orders | `GET /encounters/branch/{branch_uid}/{encounter_uid}/prescriptions`                            | `encounters.read` AND `prescriptions.read`                                                                     |
| Get one order         | `GET /encounters/branch/{branch_uid}/{encounter_uid}/prescriptions/{prescription_uid}`         | Same as list                                                                                                   |
| Create order          | `POST /encounters/branch/{branch_uid}/{encounter_uid}/prescriptions`                           | `patients.read` AND `encounters.read` AND `prescriptions.read` AND `prescriptions.create` AND `allergies.read` |
| Cancel order          | `POST /encounters/branch/{branch_uid}/{encounter_uid}/prescriptions/{prescription_uid}/cancel` | `encounters.read` AND `prescriptions.read` AND `prescriptions.cancel`                                          |

Creation also requires current backend-validated prescriber eligibility. Derive the prescriber and recording actor from authentication; no on-behalf-of selector or inference from the primary encounter practitioner. Publish eligibility using the existing staff model: active clinical practitioner, active assignment to the operational branch and any existing credential requirements. Do not invent a credential-verification system in this slice or use frontend role-name checks. Primary practitioner assignment alone is not an authorization condition.

Derive tenant, patient and patient-tenant-link from the encounter. Validate the branch, encounter, patient link and order relationship for every operation. Keep current encounter API branch rules explicit: current delivery commonly requires `branches.manage` when the token has no branch or a different branch. This is an operational delivery boundary, not a new tenant-wide clinical-history grant. Administrative access alone grants no prescription content or prescribing authority.

Add final permission definitions and intended clinical-role grants to the central metadata/matrix and existing seeding flow, preserving custom roles and overrides. Do not silently map `medications.manage`, pharmacy permissions or receptionist encounter access to prescribing. Publish caller-specific `allowed_actions` and creation eligibility/reason in the encounter prescription response. UI gates and mutation checks must use both effective permissions and current server eligibility. A new tenant-wide prescription-history endpoint is outside this encounter slice.

## Payload, lifecycle and integrity

- Create accepts catalogue UID/version, positive decimal dose value plus explicit unit, route value, bounded nonblank frequency text, positive whole-number duration plus published unit, nonblank patient instructions, the allergy list revision displayed and an explicit acknowledgement of viewing that information. Publish exact limits and accepted units. Structured frequency codes can follow; do not infer dose counts, quantity to dispense, end times or PRN maxima from prose. Regimens requiring unsupported structure are outside this form.
- Return UID, revision, tenant/patient/link/source branch/encounter, immutable medication snapshot and prescribed regimen, server-derived prescriber display/UID and creation time, status, cancellation reason/actor/time, allergy acknowledgement provenance and caller-specific actions. Return minimal clinical attribution without requiring staff-directory permissions.
- Proposed state is `prescribed -> cancelled`; neither state describes actual medication use. No ordinary edit, hard delete or reactivation. Correct a saved order through explicit cancellation and a new prescription; show the existing order until both actions have authoritative receipts and do not claim those separate actions are atomic.
- Create only while the encounter is `in_progress`, serializing against encounter closure. Closing the encounter leaves saved orders intact and readable. No outstanding-order closure blocker is proposed.
- Proposed cancellation policy: permit cancellation of an outstanding order after encounter completion, using the same operational branch authority, active eligible clinical actor and explicit cancel grant. Cancellation creates no new prescription and does not reopen the encounter. This exception needs an explicit backend contract before implementation; do not copy an in-progress-only mutation guard without resolving it. Cancelled orders are terminal. No author-only cancellation restriction is proposed; retain both original prescriber and cancelling actor.
- Cancel requires `expected_revision` and a nonblank bounded reason. Concurrent cancellation or stale revision returns a documented conflict without overwriting history. Cancellation preserves the complete original prescription with immutable audit provenance.
- Require UUID `Idempotency-Key` for create and cancel. Publish retention, tenant/actor/operation/context scoping and exact replay semantics. Identical retries reauthorize and replay the original receipt without effects, including after closure or catalogue/allergy changes; changed payload/context with the same key conflicts. Historical replay receipts expose no actionable stale eligibility. Reauthorize before returning any patient data.
- Atomically save the prescription, medication snapshot, allergy acknowledgement and audit receipt. Publish standard envelopes, pagination, deterministic `created_at DESC, uid DESC` ordering and representative 403/404/409/422 errors, including closed encounter, ineligible prescriber, inactive catalogue item, stale allergy list, revision conflict and reused key. No partial order on failure.

## Allergy visibility during prescribing

Use the existing patient allergy collection and its unfiltered summary. Show substance, current status/verification, criticality and reported reactions, preserving the distinction between criticality and reaction severity. Do not filter to medication-category records or attempt text-based matching. Make additional pages obvious; a three-item preview or filtered empty list cannot represent the full patient list.

Keep `not_assessed`, `no_known_allergies`, `unable_to_ascertain` and `allergies_recorded` distinct. Display last-review actor/time and `review_is_current`. Empty, failed, inaccessible and not-yet-loaded data must never become “no known allergies.” Existing text-only records support human review, without a claim that a selected medication is safe.

Proposed submission rule: require a successful current allergy read and explicit acknowledgement, recording the displayed list revision server-side with actor/time. Validate that revision atomically against concurrent allergy changes; return a conflict requiring refresh and renewed acknowledgement if it changed. Reset local acknowledgement after a revision or patient/session change. Acknowledgement means the displayed information was viewed; it neither creates an allergy review nor asserts clinical safety.

Not-assessed or unable-to-ascertain states remain visible and require deliberate acknowledgement; this proposal does not require inventing a no-known-allergies finding to proceed. Existing active risks remain prominent. There is no automated contraindication decision or override mechanism. Loading/failure/missing `allergies.read` blocks creation in this proposed first slice, with retry or an access explanation; it does not block separately authorized prescription history or cancellation.

If the practitioner records or reviews allergies, use the existing separate allergy workflow and its own create/update/review grants; refresh the prescribing panel afterwards. Prescription creation does not require `allergies.review` and must not submit a full-list review implicitly. Persist enough acknowledgement provenance to identify the immutable allergy revision seen without duplicating the patient list into a client-controlled payload.

## Frontend delivery after backend contract approval

1. Add typed catalogue/prescription responses, validation, scoped fetch-key factories and TanStack queries; verify permission/session/context gates before building the editor.
2. Add the encounter Prescriptions tab and list/detail states using shared UI, local layout-matched skeletons and `EmptyState` for empty/no-results/errors. Retain cancelled rows and read-only closed-encounter views.
3. Add one central prescribing modal with shared fields, local draft and independent catalogue/allergy loading. Keep full allergy review accessible inside it. Use fixed bordered header/footer and a bounded scrolling body; keep submit outside the body and guard unsaved drafts.
4. Add reasoned cancellation and conflict/uncertain-response recovery. Reuse fresh cached reads when reopening; preserve the exact retry key/payload for an uncertain submission and force fresh review after conflicts. Invalidate the scoped order list after authoritative mutations. Discard drafts and late responses on patient, encounter, tenant, viewer or access changes.

## Backend acceptance checks

- Demonstrate real catalogue structure, source/version/licence and selectable products; exercise name/brand/code search, pagination, inactive entries and a catalogue change during creation. Existing order snapshots remain unchanged after catalogue updates.
- Create/read/cancel within the authorized tenant and branch; reject foreign tenant/patient/encounter/order identifiers, missing or explicitly denied grants, ineligible/inactive/out-of-branch prescribers and direct API bypasses. Tenant admin and receptionist encounter access alone must fail clinical operations.
- Exercise all allergy assessment states, more than one page of risks, historical/refuted entries, high/unknown criticality, missing read permission, failed reads and an allergy mutation racing prescription creation. No data failure becomes a negative allergy finding; stale acknowledgement cannot save.
- Verify valid dose/unit/route/duration/instructions, invalid/blank/nonfinite values and unsupported product identities. Do not manufacture a regimen from product strength or free text.
- Race creation against closure and cancellation against cancellation; verify atomic receipts, stale revision rejection and idempotent retries after closure, cancellation, allergy or catalogue change. Permission loss still denies replay.
- Verify cancelled orders retain content/reason/actors; closing an encounter or cancelling an order does not change current medications, dispensing, stock or administration. Exercise the explicitly agreed post-closure cancellation policy.

Frontend integration is blocked on the catalogue and prescribing contracts above. Allergy visibility can reuse the delivered API; automated clinical checking remains a separate data and workflow decision. No backend capability, clinical alerting or FHIR conformance is established by this proposal.
