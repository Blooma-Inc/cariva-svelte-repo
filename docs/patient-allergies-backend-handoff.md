# Patient allergies and intolerances: plan and backend handoff

Date: 4 December 2026  
Status: First frontend slice implemented locally on 4 December 2026; changes remain uncommitted. The delivery notes and contract review below supersede the original proposal where delivery differs.  
Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md).

## Frontend delivery and verification

Implemented against OpenAPI SHA-256 `fab4ebfdf015e14ba33c67118a0c2bd08494b74d58bf3ecb25490218f9e0eee3`.

- Patient Allergies tab with current risks, past/corrected records, search, pagination, review history and readable clinical before/after changes. Tenant-wide reads do not require branch context.
- Encounter summary with assessment state, current substance preview, criticality counts, review freshness and a link into its Allergies tab. The encounter shows its own reviews independently from the global last review.
- Centrally registered recording/editing/correction/review modal using shared fields and bounded header/body/footer layouts. Patient history is read-only; writes require the encounter context and the operation's clinical permissions.
- Explicit status, verification and criticality choices; optional reaction details with stable identifiers, separate severity, exact/approximate onset handling and explicit null clearing. No coded substance catalog or prescribing-alert claim.
- Item/list revision checks, original-source preservation, exact create/review retry after an uncertain result, fresh-review recovery for uncertain edits/corrections, session guards and retained drafts during background refreshes. Entered-in-error entries remain terminal.

Automated verification: 61 focused tests passed across allergies, diagnoses and patient-tab behavior. Coverage includes branch-independent reads, missing grants, foreign patient/tenant/link responses, changed sessions, cache scope, patch omission/clearing, independent severity/criticality, mutation receipts, uncertain retries, conflict recovery and generated browser JavaScript syntax. Tenant Svelte checks reported zero errors and warnings.

Live local API verification used the existing fictional patient Tosin Akinwale, CAR/SRH-LOK/6, and new encounter `ENC/2026/000006`. The receptionist created the encounter and was denied allergy reads. The practitioner had all four allergy grants. Verified an explicit no-known-allergies review, subsequent amoxicillin risk invalidation of that assessment, idempotent create replay, stale revision rejection, rejection of an incompatible no-known-allergies review, a reasoned verification update, null clearing, a latex entered-in-error correction with typed history, and a fresh full-list review. The final current risk is amoxicillin; latex remains in corrected history.

Completed `ENC/2026/000006` after testing. Confirmed records remain readable, create replay after closure returns the original receipt without actions, and a new review write is rejected. Real page/history/review responses also passed the frontend runtime schemas.

Verification limits: live browser controls were not available, so visual interaction, narrow-screen layout and browser navigation remain unverified. Cross-branch writes, cross-tenant RLS, a clinical reader without any branch assignment, and simultaneous database writers still need broader integration fixtures; no staff grants or memberships were widened to manufacture those cases. These local checks do not establish production deployment or FHIR conformance.

## Updated contract review

Rechecked the latest `.docs/openapi.json` on 4 December 2026 through direct file access. The earlier review used SHA-256 `0d1907eee86f341cd3ad8fddb4ddf5a23a4ea58b3ab9302c51ddac7971dd81a3`; that fingerprint identifies the previous export, not this update.

All eight proposed operations are now documented: patient collection/summary, individual record, revision history, review history, encounter creation, update, entered-in-error correction and list review. Read scope, permission prerequisites, conditional branch management, open-encounter writes, cross-branch provenance, explicit assessments, item/list revisions and idempotent create/review replay are published.

The first delivery is explicitly text-only. Coded input is rejected, text duplicates are allowed without merging, and no prescribing-alert capability is implied. This is supported by the first-slice fallback below; do not build a substance catalog selector or code-based duplicate handling against this export.

The two previously requested contract cleanups are now resolved in the latest export:

1. `UpdateAllergy.onset_text` and `information_source` both explicitly accept `null`, consistent with the documented clearing rule. Omitting a field still leaves it unchanged.
2. `AllergyEventItem.snapshot` now uses `AllergyChangeSnapshot | AllergyReviewSnapshot`. Change snapshots define `before`, `after` and `reason`; review snapshots define `finding`, `information_source` and `notes`. Clinical before/after values use `AllergyHistoryContent`. Snapshot descriptions specify create, update, correction and review semantics, and exclude internal idempotency receipts.

All eight operations remain present. No blocking contract gap remains for the planned text-only first slice. Patient history remains read-only outside an encounter, and runtime authorization, seeded grants, mutation behavior and concurrency still require verification during implementation.

Integration note: patient reads deliberately return empty item `allowed_actions` because they have no encounter edit context. There is no encounter-scoped allergy GET or eligibility operation in this export. Patient history stays read-only. Encounter action visibility can follow the published permission/branch/open-encounter rules and terminal item state, with the backend enforcing every mutation; do not interpret the context-free empty array as a global prohibition or reuse actions from an old mutation receipt. If contextual server action hints are required, publish an encounter eligibility/read contract before relying on them.

No new clinical feature code or patient data was changed by this review. Documentation alone does not verify migrations, RLS, role seeding, atomicity or the acceptance scenarios below.

## Original planning review

The original frontend and OpenAPI review found no allergy workflow, permission constants, schemas or allergy/substance endpoints. That endpoint finding is superseded by the updated contract above. Inspect existing backend tables and services before introducing another model.

Reviewed OpenAPI SHA-256: `d6781d9033852f0c2621d85fba198fdc5da833f497ee8f2df4825efafa8ea86c`.

The patient page already supports permission-gated tabs and tenant-wide vitals history. The encounter sheet supports clinical notes, vitals and diagnoses, scoped mutations, closed-encounter reads and the shared modal system. Reuse those patterns.

Reviewed metadata for both Figma pages, Drafts (`0:1`) and Design Flow (`30:2`), in [Cariva EMR](https://www.figma.com/design/PVDD06MoPkK4FmQNH0D5uE/Cariva-EMR). Allergy icons and an Allergy column in patient-list frame `252:6030` exist, but no dedicated allergy editor, assessment or correction workflow was found. Use the implemented patient and encounter layouts as the starting point. The column does not require adding directory-wide clinical data to this first slice.

## First slice and practitioner workflow

1. Show a compact allergy summary near the patient identity in the encounter workspace, independently of the selected clinical tab.
2. Add an Allergies tab to the patient record for tenant-wide current records and historical/corrected entries. Preserve tab selection in the URL.
3. From an authorized, in-progress encounter, record a substance-related allergy/intolerance risk, review the existing list, update a record or mark a mistaken entry entered in error.
4. Show the current encounter's review separately from the patient's last review elsewhere. Saving one entry does not silently assert that the full list was reviewed.
5. Keep the longitudinal record visible after encounter completion. A later change uses another authorized open encounter and preserves the original source; it does not reopen or rewrite a completed visit.

Patient-profile history is readable without choosing a branch. For this first slice, create/update/review actions originate in the encounter workspace. The profile does not guess which encounter to attach a mutation to or create an encounter automatically.

No prescription workflow, drug interaction engine, automated cross-reactivity checks, pharmacovigilance incident reporting, patient self-entry, external-hospital sharing or imported records in this slice. Consent records, the patient activity timeline, NIN verification and global uploads remain backlogged. Feature-specific revision history is not the global activity timeline.

## Clinical distinctions and terminology

Use the published [FHIR R5 AllergyIntolerance resource](https://hl7.org/fhir/R5/allergyintolerance.html) and its [element definitions](https://hl7.org/fhir/R5/allergyintolerance-definitions.html) as a domain reference, not a claim of FHIR API conformance.

- Model a patient's risk from a substance separately from a reaction occurrence. This is not a general adverse-event reporting system or a diagnosis-code list.
- Keep clinical status (`active`, `inactive`, `resolved`) separate from verification (`unconfirmed`, `presumed`, `confirmed`, `refuted`, `entered-in-error`).
- Mechanism can be allergy, intolerance or unknown. Unknown maps to omission in a future FHIR representation rather than an invented FHIR code. Category can identify medication, food, environment or biologic.
- Criticality describes potential future harm (`low`, `high`, `unable-to-assess`). Reaction severity describes a particular reaction (`mild`, `moderate`, `severe`) and can be absent when unknown. Do not map one into the other.
- An explicit no-known-allergies assessment differs from missing information or an assessment that could not be completed. Neither an empty page nor a failed request establishes absence.
- A refuted entry was clinically ruled out; an entered-in-error entry was recorded mistakenly. Retain both in history with distinct labels.

Do not require a confirmed diagnosis or a known reaction date to record a reported risk. Do not invent reaction details or backfill unknown dates with today. Let the clinician choose verification and criticality explicitly, including inability to assess risk.

Substance entry must identify a proposed substance/product/class. First delivery may use required plain-text substance and reaction descriptions, with optional server-validated coding when a usable catalog exists. Preserve `system`, `code`, `display` and `version` for coded values, and label text-only entries honestly. Do not assign ICD-11 diagnosis codes as substance codes, fabricate SNOMED mappings, or imply text matching provides prescribing alerts.

No drug or substance catalog endpoint is currently published. If the backend intends to reuse `drug_reference` or another catalog, publish its supported scope, identifiers, search, pagination, release and inactive-code behavior first. A verified terminology service can follow without blocking plain-text clinical documentation.

## Ownership, authorization and provenance

- Allergy records belong to the authenticated tenant and its patient relationship, across branches. There is one longitudinal record, not one copy per encounter or branch.
- Validate the tenant-patient link on every operation. Do not trust a client-supplied tenant, patient link, author or source branch.
- Publish `patients.read` plus `allergies.read` as the proposed tenant-wide read contract, including summaries, counts and clinical revision history. It must work for a permitted reader without a selected branch or `branches.manage`.
- For writes, require `patients.read`, `encounters.read`, `allergies.read` and the relevant mutation grant. Validate the operational branch, an in-progress encounter and its patient relationship. Reuse published encounter branch authorization, including any explicit cross-branch exception; document that exception rather than broadening it in the UI.
- Propose `allergies.create`, `allergies.update` and `allergies.review`. Entered-in-error uses `allergies.update`; no hard-delete permission or generic manage bypass is needed.
- An update in branch B can modify the same patient's longitudinal record first recorded in branch A, using an authorized encounter in B. Preserve the initial branch/encounter and record the updating encounter, branch, actor and time in its revision. Do not require the original encounter to remain open.
- Practitioner assignment is a worklist concern, not an author-only edit rule. A permitted clinician can review or update another clinician's entry; preserve original attribution.
- Derive recorder/update actor and recording time from authentication/server time. Information source, such as patient, relative, prior record or clinician observation, remains separate from the data-entry actor.
- Receptionist access to patients or encounters does not grant clinical allergy access. Tenant administration alone does not grant it either.
- Update central permission metadata, system-role definitions/matrix and the existing idempotent seeding command. Preserve custom roles and user overrides. Explicitly review grants for medical practitioners and nursing roles; do not silently grant every staff role access.

## Assessment and review rules

Maintain allergy entries and immutable review events separately. A review event records its encounter, finding, reviewer, timestamp, optional source/notes and the patient-list revision actually reviewed.

The summary should expose these distinct states:

| Display state                    | Meaning                                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------------------------- |
| Not assessed / Assessment needed | No current affirmative assessment. Historical entries may still exist.                              |
| No known allergies               | An authorized clinician explicitly assessed the full list and found no current risks.               |
| Unable to ascertain              | The clinician could not establish the allergy history. Existing risk records remain visible.        |
| Allergy risks recorded           | At least one active, non-refuted, non-error risk exists, including unconfirmed or presumed entries. |

Active risks take display priority over an unable-to-ascertain review; retain the review finding separately. Show inactive/resolved, refuted and entered-in-error records in history, not as current active risks. Do not hide an active risk because its verification is unconfirmed.

- New positive risks invalidate any contradictory current no-known-allergies assertion atomically, retaining that assertion in review history. Display the changed assessment explicitly.
- Reject a no-known-allergies review while active risks remain. It must not silently refute, resolve or delete them.
- Removing the last active risk does not automatically restore an earlier no-known-allergies assertion. Require an explicit new assessment.
- Reviews record one of `allergies_recorded`, `no_known_allergies` or `unable_to_ascertain`. The first requires current active risks. Never persist `not_assessed` as a clinician's assertion of absence.
- Changes advance the patient-list revision. An older review remains historical and must not appear as review of the latest list. Track current-encounter review independently of global last-review metadata.
- Treat the list revision as an aggregate concurrency token, advanced by clinical mutations and review submissions. A new review stores the resulting post-commit revision as `reviewed_list_revision`; do not immediately make it stale by storing only the pre-submission token. Any later clinical mutation makes that review historical until the list is reviewed again.
- No mandatory allergy assessment for encounter closure in this slice. Do not add a closure blocker without a separate agreed policy.

## Proposed API delivery

All paths below are relative to `/api/v1`.

Let `P = /patients/{patient_uid}` and `E = /encounters/branch/{branch_uid}/{encounter_uid}`.

| Operation                                           | Proposed endpoint                                 | Additional clinical grant |
| --------------------------------------------------- | ------------------------------------------------- | ------------------------- |
| Patient list and summary                            | `GET P/allergies`                                 | `allergies.read`          |
| One record and provenance                           | `GET P/allergies/{allergy_uid}`                   | `allergies.read`          |
| Revision history                                    | `GET P/allergies/{allergy_uid}/history`           | `allergies.read`          |
| Review history, optionally filtered to an encounter | `GET P/allergy-reviews`                           | `allergies.read`          |
| Record a risk                                       | `POST E/allergies`                                | `allergies.create`        |
| Update an existing patient risk in this encounter   | `PATCH E/allergies/{allergy_uid}`                 | `allergies.update`        |
| Correct a mistaken entry                            | `POST E/allergies/{allergy_uid}/entered-in-error` | `allergies.update`        |
| Record review of the full patient list              | `POST E/allergy-reviews`                          | `allergies.review`        |

Read and write prerequisites above apply in addition to the operation grant. Patient reads must not require `encounters.read` just to return source encounter references; they do not expose the encounter body. Encounter mutation routes derive their patient from the encounter and verify that existing allergy IDs belong to that same tenant-patient relationship.

`GET P/allergies` needs bounded pagination, search and documented clinical/verification/category filters. Default to current active risks, with an explicit history filter. Sort high-criticality active risks first, then other active risks, then by stable timestamp/UID ordering; publish how unknown criticality is ordered without presenting it as low risk.

Return summary metadata with the list, calculated across the entire authorized patient dataset independently of filters and pagination. Include assessment state, active-risk count, high/unknown-criticality counts, historical count, current list revision and last review. Never infer a summary from the returned page, or let a branch filter establish no-known-allergies. Review history supports `encounter_uid`, `limit` and `offset` so the encounter can show its own review accurately.

Return explicit empty, inaccessible and unavailable states. A permission failure must not produce an apparently empty allergy list. Use the established `CarivaServerResp` envelope and pagination shape.

### Record shape

Required identity/provenance: `uid`, `tenant_uid`, `patient_uid`, `patient_tenant_link_uid`, immutable source branch/encounter, original recorder UID/display name, server `recorded_at`, latest updater/time, `revision` and authorized actions.

Clinical content: substance text plus optional validated coding, category, optional mechanism, clinical status, verification status, criticality, optional onset date or approximate onset text, optional last occurrence, information source and notes. Start with one identified risk per record. Do not combine unrelated substances into one free-text list.

Support an optional bounded `reactions` array, with stable reaction identifiers, manifestations and optional severity/date/description. When a reaction is supplied, require at least one manifestation. A reported risk with unknown reaction details may have no reaction entries. Publish bounds and exact field nullability in OpenAPI; proposed text limits are 200 characters for substance display and 4,000 for notes.

Expose correction reason, correction actor/time and immutable revision history. History should show which encounter/branch made each change and the relevant prior/new clinical content. Return display names directly instead of requiring broad staff-directory access or showing UUIDs as clinical attribution.

### Mutation behavior

- No hard delete. Entered-in-error is terminal for that entry and preserves original content and attribution. Require a nonblank correction reason, proposed maximum 1,000 characters.
- Require revision checks: create/review use `expected_list_revision`; update/correction also use `expected_revision`. Every mutation and its audit/review effects commit atomically. Concurrent encounter closure must prevent a new write.
- Create/review accept UUID `Idempotency-Key`. Repeating the same key/body returns the original authorized receipt rather than duplicating records. Different body with the same key conflicts. Document replay after encounter closure and retention duration; replay must never reapply effects or restore historical actions as current.
- Updates omit unchanged fields; publish exactly which optional fields can be cleared with `null`. Code system/code/version travel together, and unknown coding is rejected rather than silently relabelled.
- Clinical-status or verification changes require a reason and retain prior state. Refuted/resolved records need deliberate review before reactivation; no automatic reactivation by unrelated edits.
- Identify exact duplicate current entries using stable coding when available. Reject or return a documented duplicate conflict for review. Text-only matching can warn, but must not silently merge records or claim clinical equivalence across brands, ingredients or classes.
- Return the authoritative item/review, new item/list revisions and assessment effects. A frontend receipt does not replace a fresh check of allowed actions.

Publish errors for invalid fields, missing permissions, inaccessible context, closed encounter, stale revision, incompatible no-known-allergies assessment, duplicate entry, terminal correction, invalid coding and reused idempotency keys. Provide safe messages and stable machine codes, without leaking another tenant's records or data in totals.

## Frontend implementation chunks after contract delivery

1. Add typed schemas, explicit permission constants, request helpers, query factories and focused access/concurrency checks. Re-review the updated OpenAPI before writing UI against it.
2. Add patient Allergies history and the encounter summary, with separate local skeletons and established empty/error states. Unknown/unavailable must never render as no known allergies. No clinical summary request without its read grant.
3. Add one centrally registered lazy modal for recording/editing/correcting and a small review workflow. Use `packages/ui`, Superforms/Zod and permission/allowed-action checks. Fixed bordered headers/footers, padded body-only scrolling and preserved unsaved text on background refreshes.
4. Verify realistic fictional patient data through clinician workflows, access denials, tenant-wide reads, conflicts, corrections and completed encounters. Complete newly created test encounters afterward; preserve existing records and account grants.

Use TanStack `createQuery` and fetch-key factories for all remote reads. Cache keys include tenant, patient link, viewer/session and filters; encounter reviews/writes add branch and encounter. Invalidate patient summary/list/history and the affected encounter review after successful mutations. Do not construct tenant history by fetching every branch or encounter.

For an unconfirmed create/review, retain the exact idempotency key/body for explicit retry. For an uncertain update/correction, retain draft text but require a fresh review before resubmission. Stale revisions must not trigger a blind overwrite. Discard sensitive drafts and late responses when session or patient scope changes.

## Backend acceptance checks

- Same patient across two branches: read one shared record and update it from a new authorized encounter without altering original provenance.
- Permitted clinical reader without a branch or branch-management permission can read history; tenant admin/receptionist without allergy grants cannot.
- Cross-tenant, wrong-patient, invalid branch and inaccessible encounter IDs fail, including direct API calls. Counts and histories follow the same restrictions.
- Empty list, not assessed, unable to ascertain, no known allergies and service failure remain distinguishable.
- Active unconfirmed/presumed risks appear in the summary. Inactive/resolved, refuted and erroneous entries remain available in history.
- New positive risk and no-known-allergies invalidation are atomic. An incompatible review and concurrent stale mutations fail without partial writes.
- Severity and criticality round-trip independently. Unknown reaction dates and text-only substances remain honest and readable.
- Another authorized clinician can update; original recorder, source encounter and each revision remain intact.
- Create/review replay does not duplicate entries, including a lost-response retry. Reused key/different payload conflicts.
- Entered-in-error requires reason/revisions, is terminal and never physically removes history. Removing the last active risk never invents no-known-allergies.
- Closed encounters remain readable. Writes and a concurrent closure are serialized correctly; later care uses a new encounter.
- API docs describe scopes, permission prerequisites, revision/idempotency behavior, nullability, enumeration values, text/array bounds and lifecycle restrictions. Central grants seed idempotently.

## Standards boundary

The proposed model keeps the distinctions needed for later AllergyIntolerance mapping. It does not deliver FHIR resources, an implementation guide or validated interoperability. A future export must select a FHIR version/profile, represent negated/unknown assessments appropriately, map source terminology honestly and pass that profile's validation. Application-only assessment metadata must not be serialized as invented FHIR status codes.
