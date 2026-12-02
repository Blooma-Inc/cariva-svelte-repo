# Encounter clinical notes: backend handoff

Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md). Notes retain tenant/patient ownership and source branch/encounter. The initial encounter-scoped API below preserves current delivery boundaries; any later shared note-history read needs an explicit clinical permission contract and draft/confidentiality restrictions, independent of branch-management privileges.

Date: 2 December 2026  
Status: Encounter Notes tab and draft/read/edit/finalize/discard frontend integration implemented on 2 December 2026. Local API and practitioner-browser workflow checks passed; broader authorization/concurrency verification remains outstanding.

## Updated contract review

Reviewed `.docs/openapi.json` at SHA-256 `591f4decee75aaff2d01a294724dfa614188d46083ee26ebf9bd114f6578c1d9`. The earlier missing-endpoint finding is resolved. This section supersedes the original proposal wherever the published contract is more specific; the requirements below remain the review reference.

Published base path: `/api/v1/encounters/branch/{branch_uid}/{encounter_uid}/clinical-notes`.

| Operation                        | Required permissions                                                               | Published behavior                                                                                                                               |
| -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET` collection                 | `encounters.read` AND `clinical_notes.read`                                        | Finalized summaries and caller's own active drafts; no body; visibility before totals; `created_at DESC, uid DESC`; limit 1–100, default 20.     |
| `POST` collection                | `encounters.read` AND `clinical_notes.create`                                      | Own draft, meaningful plain text, in-progress encounter, UUID retry key; receipt is not history authorization.                                   |
| `GET /{note_uid}`                | `encounters.read` AND `clinical_notes.read`                                        | Final note or caller's own draft/discarded detail; another author's non-final record is scoped 404.                                              |
| `PATCH /{note_uid}`              | `encounters.read` AND `clinical_notes.update`                                      | Own in-progress draft only, expected revision; omitted fields preserved; blank/null title clears; final content protected.                       |
| `POST /{note_uid}/finalize`      | `encounters.read` AND `clinical_notes.read` AND `clinical_notes.finalize`          | Own latest saved draft, expected revision and UUID retry key. Reauthorized identical retry replays after closure.                                |
| `POST /{note_uid}/discard`       | `encounters.read` AND `clinical_notes.update`                                      | Own draft, expected revision and reason; retained original/revisions. Also permitted after closure for legacy reconciliation.                    |
| `GET /eligibility`               | `encounters.read` AND `clinical_notes.create`                                      | `can_create` and nullable reason without note text.                                                                                              |
| `POST /resolve-abandoned-drafts` | `encounters.read` AND `clinical_notes.read` AND `clinical_notes.resolve_abandoned` | Discards only inactive/deleted authors' drafts with a reason; returns count, never their text/identity; does not finalize another author's work. |

All note operations require `branches.manage` for another selected branch or a token without a branch. Server resolves tenant/patient/encounter ownership; primary-practitioner assignment is not authorization. The tenant-wide vitals permission does not grant notes access.

Confirmed schemas: title optional/nullable up to 200 characters; body required on create, 1–100000 characters. Update accepts `expected_version >= 1` and optional title/body. Body clearing is disallowed by the operation description even though the update schema permits null; the frontend should submit actual text when changing body and omit it when unchanged, rather than infer null semantics. Discard/resolution reasons are 1–1000 characters. Note state is `draft`, `final` or `discarded`; summary/detail include ownership, author/recorder, version, finalization/discard actors/times and optional caller-specific `allowed_actions` (`update`, `discard`, `finalize`). Detail additionally includes body and nullable discard reason. Missing actions must not be treated as permission to act.

Encounter closure now documents `409 ENCOUNTER_HAS_NOTE_DRAFTS`. Revision conflicts document `409 NOTE_VERSION_CONFLICT`; changed retry bodies document `409 IDEMPOTENCY_KEY_REUSED`. Route response maps currently describe success and 422 only, so representative 400/403/404/409 envelopes still need runtime verification and structural OpenAPI documentation. Use existing error parsing until exact machine-code properties are confirmed.

Fresh authenticated read-only checks passed against the existing completed local fixture Tosin Akinwale, CAR/SRH-LOK/6, ENC/2026/000003: practitioner list returns 200 with zero notes; eligibility returns `can_create=false` with the completed-encounter explanation. The practitioner has note read/create/update/finalize, without abandoned-draft resolution. Receptionist lacks all note grants, and list/eligibility return 403. No note, patient, encounter or permission was changed by this review.

No core endpoint blocker remains for frontend integration. Still verify create/update/finalize/discard, private draft visibility using two clinical authors, stale revisions, retry replay and concurrent closure behavior. No public version-history or correction endpoint is documented; keep those actions absent. This review does not establish backend audit retention, RLS isolation, inactive-author resolution behavior or FHIR conformance. Request selected resource mapping/fixtures and validation evidence separately; no concrete FHIR note resource schema is delivered by these application projection schemas.

Implementation sequence remains the four focused frontend chunks below, with abandoned-draft resolution restricted to a separately authorized action if exposed. No frontend clinical-note implementation was added during this contract review.

## Original review findings and first scope

The API export at SHA-256 `1dcf698a4a257f0079489f546234d79d81d5e36d962e3d036c4bc20ebd87ef86` contains encounter lifecycle and vitals operations, but no clinical-note operations. The frontend already declares `clinical_notes.create/read/update/manage`; those constants do not establish backend endpoints, seeded grants or workflow semantics. Confirm any unpublished implementation before adding a second model.

Reviewed the shared encounter sheet, its scoped query factory, action store, patient tabs and vitals form patterns. Add notes inside the existing encounter workspace after backend delivery. Reuse `packages/ui`, typed central modals, Superforms/Zod, TanStack `createQuery`, fetch-key factories, permission gates and local skeleton/empty/error states.

Rechecked both Cariva EMR Figma pages: Drafts (`0:1`) and Design Flow (`30:2`). Their metadata does not identify a dedicated encounter clinical-note screen. Clinical icons and general interface text do not specify note behavior. Use the existing patient/encounter layout as the starting point; do not invent a separate clinical navigation system.

First slice: write a general encounter note, explicitly save a draft, resume it, finalize it and read finalized notes. Prefer a plain-text body and an optional short title. Do not require a new SOAP template engine, diagnosis codes, medication orders, attachments, AI text generation, co-signing or note exports to document a routine visit. Structured templates can follow with their own contract. Consent records, patient activity timeline, NIN verification and global file uploads remain backlogged.

## Authorization and ownership

- Derive tenant, patient, patient-tenant-link and branch from the authorized encounter. Derive author and data-entry actor from authentication for this first slice; do not let a user silently author as another clinician or infer authorship from primary encounter assignment.
- Require `encounters.read` plus the operation's clinical-note permission. `patients.read` alone and receptionist encounter access do not grant note content.
- Keep existing encounter branch restrictions for this initial encounter-scoped slice. Tenant-wide vitals history is a separate permission and does not grant access to notes. Do not silently extend mental-health narrative access across branches.
- Permit authorized clinical staff to document without requiring them to be the encounter's primary practitioner. Use effective permissions plus current scope and ownership, not role-name checks in the frontend.
- Proposed draft policy: only the author may read/edit their draft; ordinary clinical readers see finalized notes. An administrative management permission alone must not expose drafts or bypass clinical-read permission. If supervisors need draft access or delegation, publish that separate policy explicitly before enabling it.
- Finalization requires an explicit `clinical_notes.finalize` grant in addition to read access, authored-note ownership and current scope. Reuse the central permission definitions and role matrix/seeding flow. Do not equate `clinical_notes.manage` or branch management with authority to finalize another clinician's work. Review actual clinical role grants and preserve explicit overrides and custom roles.

## Proposed application API

Paths below are relative to `/api/v1/encounters/branch/{branch_uid}/{encounter_uid}/clinical-notes`. Adapt naming to any established backend model, then publish the final routes.

| Operation                   | Permissions, in addition to authorized encounter scope                    | Behavior                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /`                     | `encounters.read` AND `clinical_notes.read`                               | Paginated list of finalized notes and the caller's own drafts. Filter visibility before counts.                |
| `GET /{note_uid}`           | Same as list                                                              | Full authorized note, including version and caller-specific actions.                                           |
| `POST /`                    | `encounters.read` AND `clinical_notes.create`                             | Create an authored draft; return its authoritative saved representation and reference.                         |
| `PATCH /{note_uid}`         | `encounters.read` AND `clinical_notes.update`                             | Update the caller's draft with a required expected revision.                                                   |
| `POST /{note_uid}/finalize` | `encounters.read` AND `clinical_notes.read` AND `clinical_notes.finalize` | Finalize the caller's latest saved draft with a required expected revision. No automatic finalization on save. |
| `POST /{note_uid}/discard`  | `encounters.read` AND `clinical_notes.update`                             | Audited discard of the caller’s own draft with reason and expected revision; preserve the record.              |
| `GET /eligibility`          | `encounters.read` AND `clinical_notes.create`                             | Recording eligibility and a human-readable reason; expose no note text.                                        |

Use the standard response envelope and offset pagination. Stable proposed list ordering is `created_at DESC, uid DESC`; an edit must not change which note a pagination position represents. List summaries should return title, state, author, saved/finalized times, revision and allowed actions without duplicating full note bodies. Detail returns the full body. Do not expose other authors' draft existence through totals, snippets or unavailable-action reasons.

Payloads: optional `title`, plain-text `body`, and `expected_version` on update/finalize. Document field lengths, whitespace normalization and whether a title can be cleared. Require nonempty meaningful content on creation/finalization; an incomplete clinical narrative may be saved as a draft. Preserve line breaks. Return ownership identifiers, note UID, author/recorder summary, server creation/update/finalization times, state, monotonic revision and caller-specific allowed actions. No staff-directory permission should be needed to display minimal attribution.

## Lifecycle and integrity

- Proposed initial lifecycle: `draft -> final` or `draft -> discarded`. Discarded drafts remain in audit history and are excluded from active drafts and ordinary finalized-note lists; authorized authors can still retrieve their discarded record by UID. Allow draft creation, editing and finalization only during an `in_progress` encounter. Finalized notes remain readable after encounter closure. No ordinary update may overwrite finalized text.
- Finalization is an explicit clinical attestation in the product, not a claim of a cryptographic or legally qualified digital signature. Return finalizing actor, time and saved revision.
- Proposed closure rule: reject completing/discontinuing an encounter while it has outstanding clinical-note drafts, with a documented 409 and an authorized-user-friendly explanation. Perform the draft check and encounter closure atomically, including concurrent note creation/finalization. A closure-only caller must not receive another author's draft text or identity through the error. Keep existing admission/closure restrictions. This is a proposed Cariva policy, not a FHIR requirement; publish an alternative if the backend intentionally supports post-closure draft finalization.
- Finalize the authoritative saved revision, not unsaved browser text. An update/finalize race must return 409 with a stable conflict code, leaving the original record intact. Do not automatically overwrite a conflicting revision from the frontend.
- Reuse UUID `Idempotency-Key` behavior for create/finalize: actor/tenant/encounter scoped, identical normalized requests replay the original result, altered requests with the same key conflict. Reauthorize every retry. Specify replay behavior after encounter closure, permission loss and changes to the note state; replay must never create another note or bypass current access.
- Retain internal audit events for draft changes, finalization and access according to the existing audit policy. This is separate from the backlogged patient-facing activity timeline. Keep note text out of general application logs.
- Do not ship ordinary final-note editing or hard deletion. If corrections are required at launch, publish an append-only amendment/addendum contract with reason, actor/time, source revision and preserved original text first. A later correction workflow must also define how an erroneous or wrong-patient note is marked and restricted without silently moving or overwriting it. Keep correction actions absent until supported.
- Support an audited own-draft discard so an abandoned draft does not prevent closure indefinitely. Require a reason and revision; prohibit discard of final notes. Define a separate supervised process for drafts whose author becomes inactive before enforcing a blocking closure rule in production. Do not use encounter closure to erase drafts.

Document validation errors, scope-denial/not-found behavior, lifecycle conflicts, revision conflicts and replay conflicts with stable machine codes. Provide request/response examples for an own draft, another-author draft denial, finalized note, closed encounter, empty list and stale revision. All mutations must be atomic.

## FHIR mapping decision

Use an application note projection initially; the frontend must not construct FHIR resources. Ask the backend to document its selected R5 representation, stable identities, patient/encounter references, authorship and lifecycle mapping. `Composition` is a candidate for an attested structured clinical document; `DocumentReference` can index a clinical note. Do not assume both are required. An application `draft` is not automatically a FHIR status named draft; publish an explicit mapping.

If delivering a FHIR document, a Composition alone is insufficient: document assembly requires a document Bundle with Composition first and referenced resources included. Preserve finalized content, subsequent versions and audit/provenance distinctions. Specify the chosen profile, terminology and revision rules; supply sanitized fixtures and validator results before claiming FHIR conformance. A public FHIR endpoint or global file-upload system is not required for application note capture.

Primary references: [FHIR R5 Composition](https://hl7.org/fhir/R5/composition.html), [FHIR R5 DocumentReference](https://hl7.org/fhir/R5/documentreference.html). Resource mappings inform interoperability; Cariva must still define permissions, scope, draft visibility and encounter closure policies.

## Frontend delivery after contract publication

1. Review exact schemas, grants and lifecycle rules. Add note types, scoped factory keys, gated query observers and mutation methods using current store patterns. Include viewer/access identity in cache keys; reject stale-session and mismatched ownership responses.
2. Add an encounter Notes tab with local skeletons, authorized empty/error states, note summaries and read-only detail. Load bodies on demand. Keep drafts visually distinct and do not present an unavailable list as no clinical notes.
3. Add a central note editor with explicit Save draft and Finalize actions. Preserve unsaved input on recoverable failures, recheck eligibility/access at submission, use revision guards and retained retry keys, and invalidate only relevant queries. Do not persist clinical drafts in generic browser storage.
4. Verify practitioner and receptionist behavior, save/resume/finalize, conflicts, lost-response retries, closed encounters, cross-tenant/branch rejection, draft visibility and closure races. Use realistic fictional test records in local development and finish each test encounter. Do not change clinical access grants merely to make a smoke test pass.

The original backend dependency is resolved by the updated contract above. Frontend integration and mutation verification are next. No placeholder clinical-note writes or browser-only clinical records were implemented during this review.

## Frontend implementation and local workflow verification

The shared encounter sheet now contains a permission-gated Notes tab and independent Write note action, including create-without-history-read handling. A centrally registered typed note sheet loads note details through TanStack `createQuery`, reuses fresh reads for 30 seconds, and uses shared form fields, skeletons and empty/error states. Notes are scoped by tenant, branch, encounter, patient, patient-tenant-link and viewer/access identity; private non-final data from another author is rejected by the response guard. Authoring is not inferred from primary-practitioner assignment.

Draft saving and explicit finalization are separate. Updates/discards carry the saved revision. Unknown create/finalize outcomes retain the exact payload and UUID retry key. Uncertain updates/discards and revision conflicts require an explicit reload before editing further; local text is retained until the user chooses to replace it. Finalized notes render as plain text with no ordinary editing or deletion controls. Draft discard requires a reason and preserves the receipt. Session/access loss clears local clinical content. No clinical drafts are written to generic browser storage.

Local fixture: existing realistic fictional patient **Tosin Akinwale**, **CAR/SRH-LOK/6**, new encounter **ENC/2026/000004**. Reception created the visit. The practitioner API created a draft; identical create retry returned the same UID, list summaries omitted bodies, a stale update returned 409, and encounter closure with the outstanding draft returned 409. Receptionist list reads returned 403.

The browser opened the saved version-2 draft, edited it to version 3, and finalized version 4 after an explicit confirmation. A close attempt displayed the unsaved-text prompt; Keep working preserved the editor text. A second draft was created and discarded through the frontend with a reason. Encounter completion then succeeded. After closure, the Notes tab displayed the finalized review, excluded the discarded draft from its active list and exposed no Write note action. No existing patient demographics or clinical grants were changed.

Browser checks caught and corrected the primitive sheet-close button bypassing the note's unsaved-text prompt. The note now uses its own guarded close action, with outside/escape handling for dirty or pending work. Central modal imports are memoized to avoid replacing import promises while opening related sheets.

Abandoned-draft resolution remains a backend/admin workflow; no supervisor resolution UI is exposed in this first note-authoring slice. Public revision-history reads, correction/addendum UI and FHIR serialization remain absent because their contracts are not delivered. Retention/audit guarantees are not established by these frontend checks.

Remaining live verification: another clinical author's private drafts; create-without-read and read-only accounts; cross-tenant/branch isolation; concurrent closure/finalization and parallel editing; finalization replay after closure; inactive-author resolution; and responsive layouts. These are distinct from the completed practitioner/receptionist local smoke checks and mocked regression coverage. Existing cross-branch vitals fixture limitations remain unchanged.

Final verification: 81 focused notes/vitals/patient-tab regression tests pass, including 27 new note tests; Svelte check reports zero errors/warnings. Formatting passes. Fresh authenticated API readback confirms ENC/2026/000004 is completed, its active list contains exactly one finalized version-4 note, its body matches the browser-saved text and its allowed actions are empty. An attempted final/closed edit returns 409 without changing the saved text. Receptionist detail reads and draft creation both return 403. The earlier temporary login timeout was resolved by the successful subsequent readback. Central import memoization uses a plain promise lookup cache and does not store note data.
