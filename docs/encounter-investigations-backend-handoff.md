# Investigations and laboratory orders: backend handoff

Date: 9 December 2026  
Status: Proposed first slice for backend review; not a delivered API or implementation approval.

Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md). Orders and results belong to the tenant and patient, retaining their originating branch and encounter. This proposal preserves that policy and specifies new operations rather than widening existing endpoints.

## Authorization revision — 11 December 2026

The [permission-based access backend handoff](investigations-permission-based-access-backend-handoff.md) supersedes this document's original role-code eligibility requirements under CARIVA-ACCESS-001 revision 2. Investigation ordering, cancellation, follow-up, processing, reports, review and private content use effective permissions with the retained operational and record restrictions. Roles remain default permission bundles. Backend source and frontend alignment are implemented locally; deployment and live verification remain pending.

The evidence and initial-delivery descriptions below are historical; consult `.docs/openapi.json` and [frontend delivery slices](investigations-frontend-slices.md) for implemented contracts and verification limits.

## Current evidence and delivery gaps

Reviewed the local `.docs/openapi.json` at SHA-256 `fab4ebfdf015e14ba33c67118a0c2bd08494b74d58bf3ecb25490218f9e0eee3`, frontend permission constants, clinical access policy and existing encounter handoffs. The export has no investigation catalogue, lab-order, specimen or diagnostic-report endpoints. Frontend constants include `laboratory.create/read/update/manage`, but no laboratory workflow integration was found. These constants do not establish ordering, result-release or clinical-review authority.

This is a repository review, not a live backend/database audit. The export may lag deployed work; the prescribing handoff also contains historical delivery notes. Inspect existing backend models, migrations, permissions and services before introducing equivalents, and publish the final naming/mapping in OpenAPI. Do not infer absent backend tables from absent exported paths.

## First slice and workflow

Deliver a complete manual laboratory workflow in small increments:

1. An eligible clinician opens **Investigations** in an in-progress encounter, searches a controlled test catalogue, selects one test or panel and submits an order with indication and priority.
2. Authorized laboratory staff find it in the originating branch's worklist, accept it and record minimal specimen collection details where required. They may reject an unsuitable specimen or report that the test cannot be performed, retaining a reason.
3. Laboratory staff save a result draft and explicitly release the report. A panel supports multiple named result components. Clinicians see released reports; unfinished drafts are limited to authorized laboratory staff.
4. The ordering team can see pending work and released results even after encounter completion. An eligible clinician acknowledges the exact released report version, recording review and any follow-up note. Review is not proof that treatment or patient notification occurred.
5. Corrections preserve prior released versions and reasons. A corrected report becomes unreviewed until its new version is acknowledged.

One submission creates one test/panel order. Several unrelated tests require separate submissions in this slice; do not imply atomic multi-order batches. A panel is a versioned catalogue definition, not arbitrary client-generated components.

Initial support is laboratory testing with manual result entry. Imaging/radiology, procedures, external result imports, analyser/LIS integrations, billing, attachments, specimen transport/barcodes, microbiology cultures/susceptibility and automated interpretation are separate slices. Existing global-upload deferral remains in place; do not make PDFs a prerequisite. Do not label the feature a full laboratory information system.

## Catalogue and result definitions

Backend first publishes a data dictionary and representative fictional responses for actual supported tests. A curated local catalogue is acceptable; an external terminology import is not a prerequisite. Do not fabricate LOINC mappings, normal ranges, units or clinical recommendations.

Each active selectable definition includes a stable UID, version, unique local code and code system, display name, laboratory category, accepted specimen types, specimen-required flag, collection instructions and result definition. Optional verified external coding retains source/version. Catalogue maintenance is a separate administrative operation; provide an idempotent documented seed process for this slice and preserve historical versions.

Result components have stable identifiers, names/codes, required/optional status and exactly one supported value type: decimal quantity, coded choice or bounded text. Quantity definitions publish permitted units and whether comparison operators such as less-than are supported; coded choices have stable values and labels. Permit zero and negative results where the test definition allows them; reject nonfinite numbers and unsupported precision. Do not reuse positive-only medication/vitals validation globally.

Reference intervals are test/laboratory/method dependent. Store the interval and relevant applicability metadata actually supplied for that result, or an explicit unavailable state. Preserve unit compatibility; do not silently convert units or apply universal age/sex ranges. Reported interpretation is separate from the raw value and range. Publish allowed interpretation codes, including unknown/not assessed; an omitted flag must not mean normal. Automated abnormal/critical classification is outside this slice.

Creation snapshots the chosen test/panel definition, version, component identities and specimen requirements. Reports snapshot actual units, reference intervals and interpretations. Catalogue renaming, retirement or range changes must not rewrite saved orders or reports. A missing selectable test yields no results, without free-text substitution.

## Proposed API and permissions

Paths are relative to `/api/v1`. All endpoint and permission names below are proposals. Reuse existing backend equivalents only after documenting equivalent scope and behavior. Define fine-grained grants centrally; do not interpret `laboratory.manage`, branch administration or encounter administration as automatic clinical authority.

| Operation                                           | Proposed endpoint                                                                                                                             | Required permissions                                                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Search/get catalogue                                | `GET /investigation-catalogue`, `GET /investigation-catalogue/{test_uid}`                                                                     | `investigations.read`                                                                                                 |
| List encounter orders                               | `GET /encounters/branch/{branch_uid}/{encounter_uid}/investigations`                                                                          | `encounters.read` AND `investigations.read`                                                                           |
| Create order                                        | `POST /encounters/branch/{branch_uid}/{encounter_uid}/investigations`                                                                         | `patients.read` AND `encounters.read` AND `investigations.read` AND `investigations.create`                           |
| Read order and released report versions             | `GET /investigations/{order_uid}`, `GET /investigations/{order_uid}/reports`, `GET /investigations/{order_uid}/reports/{report_uid}`          | `patients.read` AND `investigations.read`; draft restrictions also apply                                              |
| Patient order/result history                        | `GET /patients/{patient_uid}/investigations`                                                                                                  | `patients.read` AND `investigations.read`                                                                             |
| Laboratory worklist                                 | `GET /laboratory/branch/{branch_uid}/orders`                                                                                                  | `patients.read` AND `investigations.read` AND `laboratory.read`                                                       |
| Clinical pending/results-review worklist            | `GET /investigations/branch/{branch_uid}/worklist`                                                                                            | `patients.read` AND `investigations.read`; branch operational scope applies without a laboratory grant                |
| Accept order                                        | `POST /investigations/{order_uid}/accept`                                                                                                     | `patients.read` AND `investigations.read` AND `laboratory.process`                                                    |
| Record specimen collection                          | `POST /investigations/{order_uid}/specimens`                                                                                                  | Same as accept                                                                                                        |
| Record inability to perform/rejected specimen       | `POST /investigations/{order_uid}/not-performed`                                                                                              | Same as accept; reason required                                                                                       |
| Cancel unaccepted order                             | `POST /investigations/{order_uid}/cancel`                                                                                                     | `patients.read` AND `investigations.read` AND `investigations.cancel`                                                 |
| Create/update result draft                          | `POST /investigations/{order_uid}/reports`, `PATCH /investigations/{order_uid}/reports/{report_uid}`                                          | `patients.read` AND `investigations.read` AND `laboratory.results_record`                                             |
| Release report                                      | `POST /investigations/{order_uid}/reports/{report_uid}/release`                                                                               | Above read grants AND `laboratory.results_release`                                                                    |
| Start correction / withdraw invalid released report | `POST /investigations/{order_uid}/reports/{report_uid}/corrections`, `POST /investigations/{order_uid}/reports/{report_uid}/entered-in-error` | Above read grants AND `laboratory.results_correct`; releasing a correction also requires `laboratory.results_release` |
| Acknowledge released report                         | `POST /investigations/{order_uid}/reports/{report_uid}/reviews`                                                                               | `patients.read` AND `investigations.read` AND `investigations.review`                                                 |
| Read scoped audit history                           | `GET /investigations/{order_uid}/history`                                                                                                     | Same clinical read grants; draft events/content require laboratory draft access                                       |

Patient history spans authorized records within the tenant without a selected branch, `branches.manage` or an unrelated clinical-category permission. A branch filter narrows history; it does not grant access. Return released results and order states, never another category's content or hidden draft text. Apply documented confidentiality restrictions, authorization and RLS before pagination, counts and summaries. Do not assemble history by fetching every encounter.

All mutations and laboratory worklists use the order's originating operational branch. Validate active tenant membership and active branch assignment, along with the operation-specific effective permissions and existing operational branch authority. Ordering/review/cancellation and processing/result operations require their explicit effective permissions, including overrides; no clinical or laboratory role-code allowlist applies. See the authorization revision for implementation and acceptance details. Do not create new account grants or broaden memberships to make the workflow pass. Primary-practitioner status is not an independent permission.

If cross-branch administrative operation is supported, publish its exact existing branch-authority prerequisite; branch-management authority alone never substitutes for clinical/laboratory permissions or active source-branch assignment. Derive patient, tenant and encounter from server relationships, even for order-UID routes. Cross-tenant identity matches confer no access. No client-supplied actor, patient or branch may override those relationships.

Draft visibility: require the read grants plus active operational source-branch access and either result-record, release or correct authority in that branch, independently of role code. Clinical readers see only released versions and public workflow states. Audit responses must not reveal draft bodies through differences or events.

Update `seeds/data/permissions_metadata.py`, `seeds/data/roles_metadata.py` when necessary, and `seeds/data/roles_permission_matrix.py` through the existing `make seed-role-permissions ENV=staging` flow. Preserve custom grants and explicit overrides. Publish the intended clinical/laboratory default permission bundles; no automatic broad mapping from legacy laboratory grants.

## Payloads and read projections

Order creation accepts `test_uid`, `test_version`, a bounded nonblank indication, `priority` (`routine` or `urgent`) and optional bounded collection instructions. A replacement may supply `replaces_order_uid`; validate the same tenant/patient, authorized source, terminal cancelled/not-performed state and test compatibility, retaining the link without changing the old order. No diagnosis selection is required. An urgent label changes worklist ordering; it does not promise notifications or a turnaround SLA. Requester, recorder and order time are server-derived. No on-behalf-of ordering or future scheduled orders in this slice.

An order response includes stable UID/display number, revision, patient/link/source encounter/branch identifiers, immutable test snapshot, indication, priority, requester and creation time, lifecycle state, specimen/report summaries, cancellation/non-performance provenance and caller-specific `allowed_actions` with machine-readable blocking reasons. Return minimal patient identity for the worklist and attribution without requiring general staff-directory access. Do not include unreleased content in encounter summaries.

A specimen record includes stable UID, type from the order snapshot, collection time with offset, server-derived recorder, separately identified collector when supported, and optional bounded notes. Collection time cannot be future-dated. Revalidate selected collectors' active branch eligibility. If another collector cannot be reliably recorded, explicitly limit the slice to self-recorded collection rather than assuming recorder equals collector. Initial scope supports one specimen per order; a rejected specimen closes that order as not performed and recollection requires a linked replacement order.

A report draft references the order and specimen where required. It contains test-performance time with offset, performing laboratory identity, actual performer attribution distinct from the recorder, component results or explicit absence reasons, optional bounded conclusion and interpretation. Manual external report transcription is excluded. Do not infer performer from ordering/primary clinician. Server assigns author, version/revision and release actor/time. Performance must not precede specimen collection where collection is required or lie in the future; publish any supported historical-entry rules.

For each component require a value matching its type or an allowed data-absent reason, never both. No unmeasured component becomes zero/negative. Release requires every required component accounted for and all supplied results valid. Optional unperformed components remain visibly absent. Do not use absent values to assert a completed test with no work performed; use the not-performed workflow. Publish exact string lengths, decimal bounds/precision, enums and timezone handling in schemas.

Report projections include release status/version, original and correction reasons, specimen/performance/release times, laboratory attribution, result values/units/reference intervals/interpretations, review records and current-review indicator. Keep report IDs stable for each immutable released version and provide supersedes/replacement links. Review requests identify the exact released version and accept an optional bounded follow-up note; reviewer identity/time come from authentication.

## Lifecycle and concurrency rules

| Record                  | Proposed transitions and restrictions                                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order                   | `ordered -> accepted -> completed`; `ordered -> cancelled`; `ordered/accepted -> not_performed`. Completion occurs atomically with initial report release, never on draft save or specimen collection.                                                                                                                                            |
| Cancellation            | Only before acceptance and without specimens/results. Require a nonblank reason. An accepted order cannot be silently recalled; laboratory staff resolve inability to perform with the dedicated reasoned action. Cancel and accept race on the order revision.                                                                                   |
| Report                  | `draft -> final`; a final report is immutable. A correction creates a new draft linked to the released version; explicit release produces a new `corrected` version and supersedes the old one. No ordinary PATCH of released content.                                                                                                            |
| Invalid released report | Reasoned `entered_in_error` retains every version and review, excludes the report from current-valid-result summaries and marks the order as requiring resolution. The order remains completed as work was performed; publish a separate `result_resolution_required` flag. A replacement report can be released through the correction workflow. |
| Review                  | Append-only acknowledgements of a specific current released version. Release of a correction invalidates current-review status, preserving old acknowledgements. A review racing a correction must conflict if its displayed version is no longer current.                                                                                        |

Creating an order requires `in_progress` and serializes against encounter closure. Pending orders do not prevent encounter completion in this proposal. Acceptance, collection, results, corrections, cancellation within the allowed order state, and review remain available after encounter completion/discontinuation under their own permissions and branch eligibility. These actions do not reopen the encounter or create a new clinical visit. Closed encounters must not strand pending work.

Only one active report draft/correction and one current valid released report per order. A correction draft does not hide the existing valid final report; expose a correction-pending indicator without its text. No preliminary release, partial-report release, draft handover ownership or hard deletion in this slice. Publication and any later correction must remain possible without an ordinary open-encounter write guard.

All state-changing requests require a UUID `Idempotency-Key`; updates/transitions also require relevant `expected_revision` values, including order and report where both change. Document key retention, actor/tenant/operation/resource scoping and replay semantics. Identical retries reauthorize and return the original receipt without repeating effects, including after closure or subsequent lifecycle changes. Reuse with a different payload/context conflicts. Replayed receipts must not carry stale actionable permissions.

Commit clinical state, immutable snapshots, audit events and idempotent receipt atomically. Serialize competing transitions and result release against cancellation/non-performance/correction. Failed requests leave no partial report, specimen or order update. Never implement audit or current-version updates as best-effort follow-up writes.

Publish standard response envelopes, filtered totals and deterministic pagination with UID tie-breaks. Support literal catalogue search; branch worklist filters by status, priority, patient/order search and bounded dates; patient history filters by source branch, state, test and date range. Laboratory queues must show unresolved and unreviewed work after encounter closure. Define date-filter semantics and show stored instants in the source branch timezone.

Return documented 403/404/409/422 responses with stable codes for eligibility/scope denial, closed-encounter creation, retired/stale catalogue definitions, invalid transitions, specimen mismatch, missing required results, stale revisions and idempotency conflicts. Frontend must show readable messages and recovery actions; a failed result read must never render as normal results or no orders.

## Result follow-up and critical values

Keep ordering, processing, report release and clinician review as separate events. A review acknowledgement is neither authorisation of lab accuracy nor evidence that a critical-result escalation or patient contact occurred. The first slice records a reported critical interpretation prominently and includes an unreviewed-results queue; it does not provide an automated alerting service. The clinical worklist defaults to all authorized branch orders needing follow-up, with an optional requester filter rather than an author-only visibility rule. Any eligible clinician with the review grant may acknowledge a report; retain all reviewers and distinguish the current user's acknowledgement from whether the current version has any clinical review.

Before operational rollout, the facility must agree who monitors pending/unreviewed work and how urgent/critical findings are communicated and escalated. Do not display delivery/acknowledgement guarantees or claim reliable critical-result notification without an implemented, tested delivery/escalation workflow. A correction that changes a critical finding must be visible as a new version requiring review. This is an explicit rollout dependency rather than an implicit promise of a colored badge.

## Backend delivery chunks and acceptance

1. **Audit and publish contract:** identify existing models; settle effective-permission mappings, operational scope, lifecycle and post-closure operations; publish catalogue data dictionary, seed fixtures, schemas, examples and errors. Add scoped migrations/RLS and central grants without changing existing clinical access.
2. **Orders and worklist:** deliver catalogue selection, encounter ordering, patient history, branch queue, acceptance, collection, cancellation and non-performance. Verify snapshots, pagination, exact permissions, closed-encounter creation denial and accept/cancel races.
3. **Results and integrity:** deliver draft validation, release, immutable version reads, correction, entered-in-error and audit. Verify panel quantities/coded/text values, absence reasons, units/ranges, specimen timing, draft privacy, transactional release and correction races.
4. **Review and integration readiness:** deliver exact-version review, unreviewed/unresolved queues and post-closure follow-up. Export updated OpenAPI and run the complete authorization/lifecycle matrix before frontend implementation.

Required acceptance scenarios across those chunks:

- Same-tenant authorized history across two branches, including a branchless reader without `branches.manage`; deny foreign tenant/patient/order/report/specimen substitution. Filter counts before returning them.
- Missing and explicitly blocked grants, receptionist/admin without clinical grants, inactive or out-of-branch staff, ordering actors without creation permission and users without result-release permission. Direct API calls must enforce the same restrictions as visible actions.
- Clinical readers cannot see draft values, conclusions or audit diffs. Laboratory read-only staff cannot mutate. Record/release/correct authority is separately tested; publish whether the same eligible person may record and release (proposed yes for this manual slice).
- Single tests and multi-component panels; zero/negative where allowed; nonfinite and excessive-precision rejection; type mismatches; unavailable ranges; unknown interpretation; value/absence exclusivity; historical snapshots after catalogue changes.
- Cancellation before acceptance; rejected specimen and linked replacement; no collection-required report without valid specimen; incomplete required components block release; no partial release or silent result overwrite.
- Creation racing encounter closure, acceptance racing cancellation, report release racing not-performed, concurrent corrections and review racing correction. Verify atomicity and fresh `allowed_actions` after conflicts.
- Identical retries after uncertain saves and later transitions; changed payload/key reuse conflicts; permission loss denies replay. No duplicate orders, reports, specimens or reviews.
- Orders remain actionable after encounter closure; corrected/withdrawn results update valid-result summaries and review state while retaining original actors, times, reasons and reviews. Completed encounters remain closed.
- Worklists cover pending, critical-labelled, unreviewed and withdrawn-without-replacement records with more than one page. Demonstrate no claims of automatic notification or patient contact.

## Frontend integration after contract delivery

Use the existing encounter workspace and patient profile, plus a permission-gated laboratory worklist. Add scoped fetch-key factories and TanStack queries before editors. Keep independent section skeletons local, use shared `EmptyState` variants, preserve failed reads as errors and reuse fresh cached data when reopening forms.

Use central modals with shared fields, fixed bordered headers/footers, a bounded scrolling body and unsaved-close guards. Gate navigation, reads and submissions using permissions plus server actions/eligibility. Retain pending orders and released results in closed encounters. Preserve exact payload/key on uncertain saves and require renewed review after revision conflicts. Invalidate order, report, patient-history and relevant queue caches after authoritative receipts; discard drafts and late responses after patient/session/tenant/access changes.

## Domain references and delivery boundary

FHIR R5 distinguishes the service request from its diagnostic report and individual observations. Use [ServiceRequest](https://hl7.org/fhir/R5/servicerequest.html), [DiagnosticReport](https://hl7.org/fhir/R5/diagnosticreport.html) and [Observation](https://hl7.org/fhir/R5/observation.html) to guide that separation. The application statuses and permissions above are Cariva proposals, not automatic FHIR mappings. Any serialization requires explicit mappings and validation; this handoff establishes no FHIR conformance.

Backend review must resolve or confirm the proposed names, effective permissions and operational scope, seeded catalogue, result-definition support, review ownership and critical-result escalation arrangements before integration/rollout. No deployed capability or completed clinical QA is asserted by this document.
