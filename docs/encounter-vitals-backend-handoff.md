# Encounter vitals: review and backend handoff

Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md). Preserve tenant/patient ownership, source branch/encounter, permission-gated history and branch-scoped recording/staff eligibility.

Date: 1 December 2026  
Status: Frontend create/read integration implemented; local practitioner/receptionist API and frontend save/readback smoke tests passed on 2 December 2026. Corrections are unavailable; FHIR conformance is not yet verified.

Revised access-policy request (2 December 2026): [Clinical access and vitals history backend handoff](clinical-access-backend-handoff.md) supersedes the earlier branch-only patient-history recommendation. Add explicitly authorized tenant-wide patient vitals history with optional branch filtering, independent of `branches.manage`. Preserve branch/encounter recording checks and source attribution. The tenant-wide history API is now published and integrated in the patient profile; the practitioner grant is now effective and all three existing synthetic reading sets are verified through the API and patient-profile Vitals tab; receptionist history remains denied with 403. See the access handoff for the latest contract hash, 53 passing tests and remaining verification. The contract review below records the earlier encounter-scoped API review.

## Updated contract review

The updated `.docs/openapi.json` has SHA-256 `e295b5794c1adb31d91366a44602dc6a6124c270c60e43d46164f658c8fc9ac8`. It now documents the four operations below. This section supersedes the original missing-contract finding and proposed API details wherever the delivered contract is more specific; the original review and requirements remain below as the acceptance reference.

All paths below are relative to `/api/v1/encounters/branch/{branch_uid}/{encounter_uid}/vitals`.

| Method and suffix  | Exact permission requirements         | Published behavior                                                                                                                                                                                   |
| ------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /`            | `encounters.read` AND `vitals.read`   | Reading sets ordered by `measured_at DESC, uid DESC`, including after encounter closure; offset pagination, default limit 20, allowed limit 1–100. The actual collection path has no trailing slash. |
| `POST /`           | `encounters.read` AND `vitals.create` | Atomic, nonempty partial set of final observations; returns `201` and a `VitalsItem`. The actual collection path has no trailing slash.                                                              |
| `GET /eligibility` | `encounters.read` AND `vitals.create` | `can_record`, nullable `reason`, `earliest_measured_at`, `latest_measured_at`; exposes no historical vitals.                                                                                         |
| `GET /performers`  | `encounters.read` AND `vitals.create` | Minimal active branch-assigned observer options; `q`, offset pagination, default/minimum limit 10 and maximum 100. No `staff.read` dependency.                                                       |

Every vitals operation additionally requires `branches.manage` if the selected branch differs from the token branch **or the token has no branch**. Reuse existing encounter branch context for timezone conversion. Performer options do not certify credentials; the backend revalidates assignment on recording.

Confirmed payload and lifecycle rules:

- `measured_at` must include an offset and fall between encounter start and server time plus five minutes. Only `in_progress` encounters accept new readings. All other states are read-only for ordinary recording.
- Measurement fields accept decimal strings or numbers, have at most two decimal places, and are optional individually. Require a nonempty set and both BP values whenever either is supplied. Use decimal strings in frontend submissions to preserve entered precision; render absent fields as not recorded.
- Published technical bounds: BP, heart rate, respiratory rate, weight and height are 0–999999; temperature is -273.15–999999 °C; oxygen saturation is 0–100%. These are validation limits, not clinical reference ranges. Do not invent normal/abnormal labels or reject values solely on clinical interpretation.
- `pulse_rate` is explicitly the heart-rate concept with method unspecified. Temperature site/method and oxygen-saturation method/support are unspecified; do not infer them. `performer_uid` is optional and never inferred from the authenticated recorder. No BMI field or calculation is documented.
- A required UUID `Idempotency-Key` is scoped to actor, tenant, branch and encounter and retained with the record. The same normalized body replays the original receipt with `201`, including after closure; a changed body returns `409 IDEMPOTENCY_KEY_REUSED`. New recordings after closure return `409 VITALS_ENCOUNTER_NOT_WRITABLE`.
- `VitalsItem` includes ownership identifiers, measurement/creation/update times, recorder UID and nullable recorder summary, nullable performer UID, a `measurements` map of decimal strings, generic `observations` objects and version fixed at 1. No correction or deletion endpoint is available; keep Edit/Delete actions absent.
- The export documents 400 validation errors, 403 permission failures, 404 scoped encounter failures, POST 409 conflicts and schema-level 422 errors. The custom error response bodies are not structurally defined; reuse established error parsing and verify representative runtime responses before relying on a specific machine-code property.

The create/read contract has no remaining endpoint blocker. The frontend now provides contract-aligned vitals types, factory-generated request metadata, gated `createQuery` hooks for list/eligibility/performers, and a create request accepting a caller-retained retry key. List and performer reads stay fresh for 30 seconds; eligibility is refreshed on mount and before an ordinary submission. The encounter sheet has a permission-gated Vitals tab with local skeletons, reading cards and pagination, plus a centrally registered recording sheet. Create-without-read users can record from the encounter footer without fetching history. Saving returns a reference receipt and invalidates the scoped vitals cache.

Twenty-nine focused tests pass for independent permissions, scope/session isolation, cancellation forwarding, factory keys, partial-set/paired-BP validation, decimal preservation and retry-key reuse. Lint, formatting and Svelte type checks pass. An uncertain save retains the exact submitted payload/key while the recording sheet remains open and offers Retry save; a definitive 4xx rejection permits editing with a new key. No correction, deletion, normal-range interpretation or FHIR serialization is performed by the frontend.

The configured backend is local (`http://localhost:8000/api/v1`). Shell probes could not reach it, but the user's browser at `http://localhost:5173/` was accessible and a Medical Officer/Main branch session was confirmed. After the source updates, the browser returned to login, so authenticated vitals smoke testing and test-record creation remain outstanding. No database records have been created by this task. Use the browser's running app for the next live checks; do not infer that the backend is down from the shell probe alone. These automated checks do not establish database persistence or server-side retry behavior.

### Remaining backend delivery evidence

- The export describes fixed LOINC/UCUM observations, but `observations` is an array of unrestricted objects. It does not provide resource fixtures, selected profile declarations, stable member-ID/reference examples, provenance mapping or R5 validator results. Deliver the mapping and validation evidence required in section 6; do not claim FHIR conformance from this OpenAPI schema. This does not block integrating the application projection.
- Supply a representative populated `VitalsItem` and verify exact `measurements` keys, null/omission normalization, numeric precision, replay identity, recorder-versus-performer attribution, eligibility rejection and custom error envelopes against the target backend. The frontend can use the documented flat measurement names, but must validate responses rather than infer clinical semantics from generic Observation objects.
- Confirm deployed migration/permission-seed steps and final clinical/admin role grants. Endpoint permission descriptions establish the contract, not that grants are seeded or access checks pass in the target environment.
- Corrections, status transitions beyond final capture, revision history and native FHIR service delivery remain later work; they are not prerequisites for the documented append-only slice.

## Scope and evidence

Start clinical documentation with recording and reviewing vitals during an encounter. Support repeated measurements in the same visit. Clinical notes, diagnoses, prescriptions, orders and admission/discharge changes are separate slices. Consent records, the patient activity timeline, NIN verification and global file uploads remain backlogged; none is a prerequisite for vitals.

Original baseline review: inspected the tenant encounter components, hooks, types, mutation store, permission utilities, shared form/loading/empty-state components, and `.docs/openapi.json` at SHA-256 `039f4b9d56650dd01c1572d5580c14b786022bbfbb49b055c7037480096eec79`. The export identified itself as API `v1`. A read of `http://localhost:8000/openapi.json` failed because the local backend was unreachable. The updated contract review above supersedes this baseline's missing-vitals finding. Neither static review establishes deployed behavior.

| Capability              | Confirmed support                                                                                                                                                               | Vitals implication                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Patient encounters      | `/patients/[id]/encounters` lists visits and opens the shared encounter details sheet. There is no dedicated clinical workspace route.                                          | Extend this existing entry point first.                                      |
| Encounter details       | Overview, status history, practitioner history, patient summary, linked appointments and caller-specific lifecycle actions.                                                     | Preserve these sections and their permissions.                               |
| Branch context          | `GET /api/v1/encounters/branch/{branch_uid}/context` returns UID, name and timezone under `encounters.read`. Cross-token-branch access additionally requires `branches.manage`. | Reuse for measurement display and local-time input conversion.               |
| Encounter lifecycle     | Assignment uses `encounters.update`; closure separately uses `encounters.close`. New encounters start `in_progress`.                                                            | Neither permission grants clinical access. Do not add a Start action.        |
| Vitals permissions      | Frontend enum contains `vitals.read`, `vitals.create`, `vitals.update`, `vitals.manage`.                                                                                        | These names alone do not establish server enforcement or seeded role grants. |
| Vitals data             | The updated export now documents list, record, eligibility and performer routes; the frontend still has no vitals requests, hooks, store or screen.                             | Integrate the confirmed create/read contract described above.                |
| Shared UI/data patterns | `packages/ui`, Superforms/Zod, `FormField`, central lazy modal bank, TanStack `createQuery` and per-domain fetch-key factories already exist.                                   | Reuse these patterns; no separate UI framework or manual read cache.         |

## Figma review and layout direction

Reviewed both available pages, Drafts (`0:1`) and Design Flow (`30:2`), in [Cariva EMR](https://www.figma.com/design/PVDD06MoPkK4FmQNH0D5uE/Cariva-EMR). Their metadata contains no dedicated encounter/vitals screen. Clinical icons and clinical-access copy are not a vitals workflow design.

Inspected the design context and screenshot of [patient profile / demographics, node 252:6789](https://www.figma.com/design/PVDD06MoPkK4FmQNH0D5uE/Cariva-EMR?node-id=252-6789). It uses a persistent patient summary, a visit overview, tabbed content and bordered sections. Reuse this visual language and the implemented encounter sheet; do not copy its consent, risk or diagnosis content into vitals.

Proposed first UI: a permission-gated Vitals tab in encounter details, showing encounter-specific reading sets with measurement time, recorder and explicit units; Record vitals opens the central form flow. Retain the patient/encounter identity above it. Begin with a readable paginated list, without trend charts or a new top-level clinical navigation item. An empty field means not recorded, never zero or normal. No clinical interpretation badges or thresholds without an agreed backend policy.

## Backend contract required

Identify any implemented unpublished endpoints first. The following paths and field names are proposals relative to `/api/v1`; adapt to an established backend vitals model where one exists, then publish the exact contract.

### 1. Encounter-scoped list and recording

| Proposed operation                                            | Required permission proposal          | Purpose                                                                                  |
| ------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `GET /encounters/branch/{branch_uid}/{encounter_uid}/vitals`  | `encounters.read` AND `vitals.read`   | Paginated reading sets for this encounter.                                               |
| `POST /encounters/branch/{branch_uid}/{encounter_uid}/vitals` | `encounters.read` AND `vitals.create` | Atomically record one measurement set. Reading existing vitals is separately authorized. |

Retain the standard `{ data, message, meta, status }` response envelope and offset pagination (`limit`, `offset`, `meta.total`). Default ordering: `measured_at DESC, uid DESC`. Return all saved measurements, not a single mutable latest-vitals record. No separate latest endpoint is required initially.

Derive tenant, patient and patient-tenant-link ownership from the authorized encounter. Validate tenant/branch/encounter relationships on every request, including any record UID used by correction endpoints. Do not trust client-supplied ownership or recorder IDs. Follow the encounter branch policy: cross-token-branch access additionally requires `branches.manage`. Neither broad patient-directory nor staff-directory access should be necessary just to record or display scoped vitals.

### 2. Measurement payload and response

Proposed fixed units for the first slice:

| Payload field                 | Unit / shape              | Required contract decision                                                                  |
| ----------------------------- | ------------------------- | ------------------------------------------------------------------------------------------- |
| `measured_at`                 | Offset-aware ISO datetime | Required measurement instant; distinguish it from server recording time.                    |
| `systolic_bp`, `diastolic_bp` | mmHg                      | Require both numeric values initially; partial BP needs explicit component absence reasons. |
| `pulse_rate`                  | beats/min                 | Document accepted precision and technical bounds.                                           |
| `respiratory_rate`            | breaths/min               | Document accepted precision and technical bounds.                                           |
| `temperature_c`               | °C                        | Document precision and whether measurement site is required.                                |
| `spo2_percent`                | %                         | Document precision and oxygen-support context if required by the backend model.             |
| `weight_kg`                   | kg                        | Document precision; no automatic reuse of a prior measurement.                              |
| `height_cm`                   | cm                        | Document precision; no automatic reuse of a prior measurement.                              |

Accept partial sets with at least one measurement; do not require every field for routine recording. Specify omission, blank and null semantics, pair validation, finite numeric validation, and supported limits in the schema. Technical validation must not reject a value merely because it is clinically abnormal. Clinical reference ranges and alerts are outside this slice. Pain scores, glucose and other observations can follow once their scales, units and workflows are defined.

Return the saved set with `uid`, tenant/branch/encounter/patient/link UIDs, `measured_at`, `created_at`, `updated_at`, recorder UID and nullable minimal `{ uid, display_name }` recorder summary, all supported nullable measurements and their explicit unit contract. Unavailable staff summaries must not fail the list or require `staff.read`. Preserve stable identities, statuses and versions for constituent observations from the first release; publish their mapping to the reading-set UID. Include the exact correction/action fields if corrections ship. A group-level status must not conceal differing member statuses.

The initial frontend can omit BMI. If supplied, calculate it server-side only from compatible height and weight measurements, document its source/rounding, and return null when unavailable; never combine unrelated historical readings silently.

### 3. Encounter eligibility and measurement time

Proposed initial policy: record only while the encounter is `in_progress`; retain permitted reads after closure. Explicitly confirm treatment of `discharged` encounters before integration. `completed`, `cancelled`, `discontinued` and `entered_in_error` must not silently accept ordinary new readings. Do not change the encounter lifecycle or require appointment permission to record vitals.

Recheck current encounter state inside the write transaction so concurrent closure cannot bypass the rule. Expose recording eligibility and its reason through a vitals-scoped response or permission-aware capability on encounter details, including for create-without-vitals-read users. Keep existing lifecycle action names separate. Direct POST requests must enforce the same rule.

Store measurement instants separately from server recording instants. The frontend will convert `DateTimeField` local values using the authorized branch timezone, not the browser timezone. Document allowed retrospective recording, earliest permitted measurement time relative to encounter start, future-time tolerance, and daylight-saving ambiguity handling. Return field errors for rejected times; do not silently replace them with the server clock.

### 4. Corrections, audit and retries

Define correction behavior before exposing `vitals.update` or `vitals.manage`. Prefer auditable corrections retaining the original reading, actor, reason, time and changed values; do not silently overwrite clinical history or hard-delete it. Identify the exact endpoint/body and revision guard, who can correct another recorder's entry, whether closed-encounter corrections are allowed, and how entered-in-error readings appear and are excluded from any latest summary. A scoped revision-history read must have explicit permissions. This is vitals audit, not the backlogged patient activity timeline.

An append-only create/read delivery can ship first if corrections are explicitly marked unavailable; the frontend must not show unsupported Edit/Delete actions. Do not make an advanced correction editor a prerequisite for basic vitals capture, but preserve backend audit records from the first release.

Provide a scoped retry-safe create contract, such as `Idempotency-Key`: retrying the same request must not duplicate a saved set after a lost response; a deliberately repeated measurement must still create a separate set. Publish key retention/replay behavior and conflicts for key reuse with a different body. Validate the full set before writing and commit it atomically.

Document precise statuses and machine-readable error details for validation, scope denial/not-found, lifecycle conflicts, duplicate retries and stale corrections. Existing encounter domain restrictions use 400; do not silently alter them. New vitals routes may use documented 409 conflicts. Rejections must leave measurements and mutation audit history unchanged.

### 5. Permissions and delivery

Confirm exact `vitals.*` semantics and clinical/admin default grants. Do not infer rights from role names or give reception clinical access through `encounters.read/update`. Keep navigation, read and write permissions independent. An explicitly authorized create-without-vitals-read user should receive a save receipt without a history link or an automatic list fetch; subsequent history remains gated.

Use the central permission definitions and role matrix (`seeds/data/permissions_metadata.py`, `roles_metadata.py`, `roles_permission_matrix.py`) and existing `make seed-role-permissions ENV=...` flow. Preserve custom grants and explicit user overrides; no feature-specific seeder. Return migration identifiers, seeding/deployment steps and final grants with the backend delivery.

Publish updated OpenAPI with exact permission descriptions, request/response schemas, field bounds/precision, representative partial/multiple/empty results, measurement-time rules, pagination, eligibility, errors, idempotency and any supported correction/history contract. Implement and validate the FHIR mapping below while preserving the backend's existing encounter/admission mappings.

### 6. Required FHIR R5 mapping

Target **FHIR R5 5.0.0** (`hl7.fhir.r5.core#5.0.0`), using the core Vital Signs and applicable measurement-specific profiles. The mappings below are delivery requirements, not a claim that the existing backend already implements them. Identify any additional implementation guide explicitly; do not silently mix R4, R5 or development-build definitions.

Cariva's encounter-scoped routes, response envelope, offset pagination and flat form payload are application contracts. They can remain simple projections over the clinical model. They are not a FHIR REST API. A native FHIR endpoint, CapabilityStatement and standard search interface are a separate delivery scope; do not claim server conformance from a valid Observation export alone. Storage need not use raw FHIR JSON, but must retain sufficient semantics for deterministic, validated R5 resources.

#### Resource structure and terminology

Represent each captured vital as an `Observation`; use one multi-component Observation for BP. A reading-set UID groups the submission without replacing member identities. If exported as a panel, use LOINC `85353-1`, `hasMember` references, and no panel numeric value. Repeated sets produce new observation identities.

| Measurement            | LOINC code | Fixed initial UCUM code |
| ---------------------- | ---------- | ----------------------- |
| Heart rate             | `8867-4`   | `/min`                  |
| Respiratory rate       | `9279-1`   | `/min`                  |
| Body temperature       | `8310-5`   | `Cel`                   |
| Oxygen saturation      | `2708-6`   | `%`                     |
| Body weight            | `29463-7`  | `kg`                    |
| Body height            | `8302-2`   | `cm`                    |
| BMI, if provided       | `39156-5`  | `kg/m2`                 |
| BP grouping            | `85354-9`  | No top-level quantity   |
| BP systolic component  | `8480-6`   | `mm[Hg]`                |
| BP diastolic component | `8462-4`   | `mm[Hg]`                |

Use coding system `http://loinc.org` and quantity system `http://unitsofmeasure.org`; display labels are separate from machine codes. Confirm whether `pulse_rate` means the heart-rate concept above and document measurement method where relevant. For pulse oximetry, retain the required oxygen-saturation coding and include method-specific coding when appropriate; do not infer a measurement method from a number. Source: [R5 Vital Signs guidance](https://hl7.org/fhir/R5/observation-vitalsigns.html).

Every emitted measurement requires `status`, category `vital-signs` under `http://terminology.hl7.org/CodeSystem/observation-category`, the applicable code, patient `subject`, measurement time and a quantity or supported coded absence reason. Validate against the [formal Vital Signs profile](https://hl7.org/fhir/R5/vitalsigns.html) and the applicable individual profile; retain site/method/context when required by the chosen profile or actual capture workflow.

For BP, include both coded components; put values on the components, never on the BP resource's top-level `valueQuantity`. Initially require both values when BP is submitted. If partial BP is supported, extend the payload with explicit coded component absence reasons, validate against the [BP profile](https://hl7.org/fhir/R5/bp.html), and preserve them in responses. Do not invent an absence reason from null. An entirely unentered vital creates no Observation; an explicitly recorded inability to measure requires a supported absence-reason workflow. A value and its absence reason cannot coexist on the same element.

#### Identity, timing and attribution

| Cariva data                           | FHIR mapping / required distinction                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient derived from encounter        | `Observation.subject` references the mapped Patient; the tenant-link UID remains an internal scope identifier.                                      |
| Authorized encounter                  | `Observation.encounter` references the mapped Encounter; require this for this slice even though base FHIR permits observations outside encounters. |
| `measured_at`                         | `Observation.effectiveDateTime`, preserving the actual measurement instant.                                                                         |
| Availability of this result version   | `Observation.issued`; do not equate it with original creation time unless those events coincide.                                                    |
| Resource revision                     | `meta.versionId` and `meta.lastUpdated` under the documented mapping; database update time alone is not clinical measurement time.                  |
| Responsible observer                  | `Observation.performer` references the appropriate mapped Practitioner/PractitionerRole or other supported actor.                                   |
| Data-entry actor and correction actor | Retain separately in audit/provenance; the logged-in recorder is not automatically the performer or encounter's primary practitioner.               |

Document resource ID/reference resolution and keep it stable across retries and corrections. If recorder and performer differ, supply a scoped capture/defaulting policy and minimal authorized lookup rather than a broad staff-directory dependency. Sources: [R5 Observation definitions](https://hl7.org/fhir/R5/observation-definitions.html) and [R5 Provenance](https://hl7.org/fhir/R5/provenance.html).

#### Status and correction semantics

Proposed simple capture policy: saving an asserted, complete reading makes it `final`. A partial set can contain final measurements; omitting weight does not make a recorded temperature preliminary. If review is actually required, specify `preliminary` and its finalization workflow before integration. Encounter status and Observation status are separate lifecycles.

When correction support ships, a correction to an erroneous final value uses `corrected`; an addition/amendment uses `amended` as appropriate; a withdrawn invalid record uses `entered-in-error`. Define allowed transitions and retain stable resource identity plus prior versions. New measurements are new Observations, not corrections. Keep entered-in-error entries visible as such to authorized history readers and exclude them from valid summaries. Preserve correction reasons and version-specific actor/time provenance; a status change alone is not an audit trail. Source: [R5 Observation status definitions](https://hl7.org/fhir/R5/codesystem-observation-status.html).

Branch authorization, permissions, encounter write eligibility, retry keys and optimistic concurrency remain explicit Cariva policies. FHIR does not prescribe this project's exact grants or restriction to in-progress encounters. Likewise, the rule against hard deletion is a Cariva clinical-history requirement, not a claim that FHIR prohibits DELETE.

#### Backend conformance evidence

Deliver the field/resource mapping, selected profile canonical URLs and package versions, terminology version policy, sanitized R5 JSON fixtures, and validation results from an R5-capable validator. Include a complete set, temperature-only set, BP, repeated measurements, and supported correction/entered-in-error cases. Add partial BP with coded absence reasons only if that workflow ships. Validate cardinalities, invariants, terminology/UCUM codes and reference consistency; report unresolved warnings and terminology-validation limitations. Setting `meta.profile` alone proves nothing.

Verify projection round trips retain values, codes, units, times, statuses and identities; retries retain identities while intentional repeats create new ones. No public FHIR service or frontend FHIR serializer is required for this slice. Do not describe the feature as FHIR-conformant until the relevant generated resources pass the stated profiles and the mapping is verified.

## Frontend plan after contract delivery

Implement as small, separately reviewable, uncommitted chunks:

1. Add contract-aligned types, request functions, vitals fetch-key factory and a `createQuery` hook. Keys include tenant, branch, encounter, filters/pagination and viewer/access identity. Recheck access before requests and before accepting responses; reject mismatched ownership and discard stale-session results. Use a deliberate freshness window so reopening fresh content reuses cached reads; invalidate scoped queries after mutations and force a refresh after conflicts.
2. Add the Vitals tab and reading list to the shared encounter details sheet. Gate the tab and reads by `encounters.read` plus `vitals.read`; expose a separately gated record action for authorized create-only users. Mount list queries only while their section is active. Preserve independent overview/history/context loading and existing lifecycle actions.
3. Add the recording form using Superforms/Zod, `FormField`, shared `InputField`, `DateTimeField`, and any contract-required shared controls. Put API writes/loading/errors in the vitals store; retain unsaved drafts locally and clear them on scope/access loss. Register the typed form context and lazy modal in the central modal system; use the appropriate shared title/description components. Recheck permissions and eligibility at submission, use the agreed retry key and consume the authoritative response.
4. Verify role/scope gates, repeated measurements, time conversion, fresh-cache reopening, permission loss, mutation recovery and responsive layouts. Implement correction UI in a later focused chunk only if its backend contract is delivered.

Use content-matching skeleton rows/cards locally for vitals reads and field-matching skeletons for any independently fetched editor data. Use shared `EmptyState`: permission-gated Record vitals for empty data, `kind="error"` with secondary retry on failure, and `kind="no-results"` with secondary clear filters only if filters are introduced. Never display a failed request as an empty clinical record. Preserve unentered values, explicit units, inline validation and recorder/time attribution.

## Acceptance checks for backend and integration

- Two recordings in one encounter remain distinct, consistently ordered and paginated; both retain measurement and recording times and actors.
- Partial sets succeed; empty sets, invalid numbers, unsupported units/precision, incomplete BP under the agreed rule and invalid measurement times fail atomically with useful field errors.
- Wrong tenant/branch/encounter/patient combinations and inaccessible reading IDs cannot read or mutate data, including direct requests. Test the established cross-branch exception separately.
- Encounter read/update/close permissions alone do not expose vitals. Read-only and create-without-vitals-read users follow their independent grants; explicit permission overrides remain effective.
- Concurrent encounter closure and recording cannot bypass eligibility. Closed visits retain authorized historical reads, and every state follows the documented write/correction policy.
- Retried writes after a lost response do not duplicate records. Separate intentional measurements succeed; reused keys with altered payloads follow the documented conflict behavior.
- If corrections ship, competing edits reject stale revisions, preserve original values and attribution, and do not silently change the latest-valid-reading calculation.
- Frontend requests, cache entries and pending forms cannot leak across viewer/tenant/branch/encounter changes; fresh reopen reuses cache and successful mutations refresh only affected data.
- Generated R5 Observations validate against the declared profiles with correct terminology, units, patient/encounter references and measurement times; omitted measurements do not become fabricated observations or absence reasons.
- BP has both component codes and no top-level quantity; missing component values require explicit supported absence reasons. Corrections preserve identities and prior versions; repeated measurements have new identities.

The initial review changed documentation only. Frontend create/read integration is now implemented; no backend behavior was changed. Authenticated runtime, responsive visual checks, permission smoke tests and database persistence verification remain necessary after the development browser session is restored.

## Live browser verification, 2 December 2026

Signed in successfully through the running local frontend as a Medical Officer in Main branch. Verified patient and encounter reads, the Vitals tab and empty-reading state, eligibility loading, and the recording sheet. Empty submission and an incomplete blood-pressure pair display validation errors without saving.

Live testing found a generated-JavaScript syntax error from optional function parameters in the recording components. Replaced those parameters with explicit undefined defaults and verified the corrected sheet opens. Added regression checks that compile all three vitals components and parse the generated JavaScript using Node.

Initial browser checks did not persist dummy readings because the available encounter belonged to an existing named patient. The user subsequently supplied separate receptionist and practitioner test accounts, enabling the dedicated synthetic fixture below without altering existing patients.

### Completed two-account integration test

Reception registered **Synthetic VitalsTeste91e56bb**, patient number **CAR/SRH-LOK/5**, and created **ENC/2026/000002** in Main branch. Its visit reason explicitly identifies synthetic integration testing. Keep this fixture available for review; it is not real clinical data.

- The practitioner recorded two sets through the API: temperature `37.20` °C with heart rate `72` beats/min, then BP `120/80` mmHg with oxygen saturation `98`%. A new authenticated read returned both sets with the expected ownership scope.
- Replaying the first request with the same key/body returned the original UID and did not create another set. Reusing the key with a different value returned 409.
- Receptionist vitals reads and writes both returned 403. The practitioner's independent encounter-read/vitals-create/vitals-read grants were confirmed.
- The practitioner then saved weight `70.50` kg and height `170` cm through the actual frontend form. A success receipt appeared, the list refreshed to three sets, and all three remained visible after a full page reload. Missing measurements display as Not recorded, with explicit units, recorder and branch-local timestamps for saved values.
- Existing patient records were not modified. No permission grants or backend code were changed. Automated coverage remains 32 passing focused tests, including generated-JavaScript regression checks.

Remaining verification: responsive visual checks, create-without-read and read-only accounts, cross-tenant/branch isolation, concurrent closure/write behavior and backend FHIR profile validation. These are not established by the two-account smoke test.

## Workflow follow-up, 2 December 2026

Simplified the recording sheet: measurements appear first; current measurement time is set at submission, with explicit earlier-time entry and observer selection behind optional controls. Observer lookup is disabled until requested. An omitted observer remains unknown, preserving the recorder/performer distinction. Optional entry controls are excluded from the backend payload, and uncertain retries retain the submitted timestamp/body/key.

Created realistic fictional local fixture **Tosin Akinwale**, **CAR/SRH-LOK/6**, **ENC/2026/000003** using the receptionist account. The practitioner saved BP `118/76` mmHg, heart rate `74` beats/min, respiratory rate `16` breaths/min, temperature `36.70` °C, saturation `98`%, weight `68.40` kg and height `165` cm through the actual form, then completed the encounter through its confirmation flow. The completed encounter visibly retains all measurements and no longer exposes the recording action. Optional time and observer controls were opened and returned to their defaults before the save. Browser testing caught and corrected missing Superforms context around the shared checkbox controls.

The previous fixture ENC/2026/000002 was confirmed completed; its eligibility returns `can_record=false` and a direct new vitals POST returns 409. Existing history remains readable. No existing real-patient records or permission grants were changed.

Cross-branch live validation remains blocked by the supplied account setup: both tokens select Main branch, the practitioner has only one active branch assignment, and neither supplied role has branch-management or branch-directory permission. No branch assignments, clinical grants or tenant isolation rules were changed to manufacture a passing test. A dedicated fixture with readings authored through an authorized second-branch session is still needed.

Clinical notes review and proposed backend contract are in [encounter-clinical-notes-backend-handoff.md](encounter-clinical-notes-backend-handoff.md). No note endpoints were present in the reviewed API export, so note writes remain pending contract delivery.

Fresh authenticated readback confirms ENC/2026/000003 is `completed`, patient history contains one complete saved set with the entered decimal strings, `performer_uid` remains null, and recording eligibility is false. The final focused suite passes 54 tests; targeted ESLint and formatting checks pass.
