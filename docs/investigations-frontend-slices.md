# Investigations frontend delivery slices

Updated: 24 December 2026.

Contract: `.docs/openapi.json`, SHA-256 `a8bd8e09671b6c2ed1c6188f8f6a476504ef88b3970d72d5d055ee878c469009`.
Requirements: [backend handoff](encounter-investigations-backend-handoff.md); access: [CARIVA-ACCESS-001](patient-data-access-policy.md).

## 1. Encounter ordering and cancellation

API foundation and encounter ordering/cancellation UI implemented locally; live browser/API verification pending.

- Catalogue/order types match the exported response envelopes, including shared definitions, tenant offerings, development-fixture provenance, specimen and released-report summaries.
- Scoped TanStack queries support catalogue pagination, encounter orders and exact order detail. Catalogue readiness stays separate from request failure. Tenant-wide detail reads do not require a selected branch or encounter-read grant.
- Request validation checks selected catalogue version/revision and the tenant offering revision for shared tests. Creation also checks server eligibility; cancellation checks the original order revision and caller-specific actions without requiring an open encounter.
- The mutation store retains exact request/key snapshots after uncertain create or cancel responses. Permission/revision failures require refresh; late receipts after session/access changes are discarded.
- Queries and mutations use the existing active operational branch for encounter actions. Other-branch administrative operations are not introduced by this frontend chunk; server authorization remains authoritative.

The encounter Investigations tab now includes paginated orders with expandable details and source-branch timestamps. A centrally registered sheet supports controlled catalogue selection, explicit test-fixture labelling, indication, priority and optional collection instructions. Cancellation refreshes exact order detail and requires a reason and explicit confirmation. Both flows guard unsaved closure, preserve uncertain retries, check current server eligibility/actions, invalidate scoped queries after authoritative receipts, and return to the Investigations tab.

Next verification: exercise ordering, validation, cancellation, conflict recovery, closed-encounter reads/cancellation and narrow viewports with fictional records against the running application. No live verification has been claimed.

## 2. Patient history and clinical follow-up

Implemented locally; live verification pending. Patient profiles now expose a permission-gated Investigations tab persisted through `?tab=investigations`, with tenant-wide order history and released-report summaries. History requires patient/investigation read permissions without a selected branch, encounter-read or branch-management grants.

The Clinical follow-up page provides the active clinical branch worklist, including pending, unreviewed, unresolved, reported-critical and all-order views. Search, priority, patient-history status filters, clear/reset, refresh and pagination use server-filtered collections. Closed encounters do not hide follow-up work. Source branch/encounter references and source-timezone attribution remain visible.

Worklist reads require an active branch assignment and patient/investigation read permissions, with server authorization remaining authoritative. Navigation requires both read grants. No laboratory grant is introduced for clinical follow-up. New collection query keys isolate tenant, patient/link or branch, filters and viewer/session. Foreign-scope and late-access responses are rejected. Create/cancel receipts invalidate both encounter and collection caches.

Order/report detail viewing and review actions are now connected through slice 4. Critical labels and review summaries do not imply escalation, treatment or patient contact.

## 3. Laboratory processing and specimens

Implemented locally; live verification pending. The Laboratory page uses the source-branch processing collection with active source-branch assignment and patient/investigation/laboratory read-grant gates. Central investigation details provide acceptance, self-collected specimen recording and reasoned non-performance/specimen rejection, each with current actions, exact revisions, explicit confirmation and idempotent retry handling. Collection requires a saved specimen type, explicit self-collection and an offset-aware time after ordering. Recollection can be linked from an open encounter through the previous not-performed orders picker; the same test and fresh catalogue/offering revisions are required. The previous order/specimen is retained.

## 4. Results, corrections and clinician review

Implemented locally; live verification pending. Versioned result reads and the result viewer are connected to encounter lists, patient history, clinical follow-up and the laboratory worklist. The shared editor records quantity/coded/text components against the immutable test definition, explicit absence reasons, declared units, optional comparators, supplied reference bounds/text/applicability/method and reported interpretations. Zero/negative values are accepted where allowed; decimal bounds use exact scaled integers without converting stored values to floating point. Saving partial drafts is separate from explicit release. Required components and at least one measured result are checked before release.

Released content is immutable. Reasoned corrections create a new private draft; withdrawal retains history and version-specific clinical review acknowledges the exact current report. Order/report revision checks, current actions, effective-permission checks and scoped receipt validation apply at submission. Uncertain requests retain their exact key and payload; validation errors retain the editable form, while conflicts require explicit draft discard and fresh review. Local close guards preserve the draft when Keep working is selected.

Performer delivery boundary: new result entry explicitly records the signed-in permitted actor as self-performer, with separate performer and source-branch attestations. Editing preserves the saved performer rather than guessing or selecting another staff member; the backend revalidates eligibility. There is no minimal laboratory-performer lookup in this export. No standalone server-draft abandonment action is implemented because that action/status is not published; not-performed resolution and retained report visibility follow the backend contract.

## Verification boundary

Automated foundation checks cover permissions, scope/session changes, catalogue/offering revisions, receipt validation, idempotent retry handling and conflicts. Component compilation and focused laboratory/result lifecycle tests are also checked. No browser workflow, live endpoint behavior, deployed seed state or operational readiness is established by these automated checks. Complete live fictional-patient QA as each UI slice becomes available.

## Permission alignment — 24 December 2026

Aligned locally with the backend's generated `docs/investigations-permission-access-openapi.json` and authorization handback. Endpoint, payload and response shapes are unchanged; the imported descriptions publish permission-based eligibility and updated blocking reasons. This does not establish deployed behavior.

Investigation worklists, private report reads and processing/result/review actions no longer inspect role codes. Effective permissions remain required independently for each action; laboratory worklist permission does not grant processing or private report access. Correction drafts retain their combined edit/release/correction requirements. Active token/source-branch assignment, patient/tenant/encounter relationships, lifecycle guards and current server action hints remain enforced. The frontend still operates only in its existing active token branch; cross-branch administrative writes are not introduced.

Session and query isolation retain actor, authentication session, tenant, operational branch and effective grants. A role-only change with unchanged grants does not invalidate an uncertain retry. Changed permissions or branch/session scope still block submission and discard late responses. Self-collection, self-performer entry and historical attribution are unchanged.

Focused regression coverage includes nurse/custom-role access, missing base/action grants, independent processing/result/review authority, branchless released history, private draft responses and permission-revoked retries. Live staging verification with explicitly configured fictional-patient accounts remains pending. No permission grants, staff assignments, deployment, migration or seed execution is part of this frontend change.

Local validation: 87 focused tests passed across investigation hooks and the ordering mutation store; `svelte-check` reported zero errors and zero warnings. Changed-code ESLint and `git diff --check` passed. The investigation endpoints and schemas match the backend-generated permission-access export. The latest full API export also includes separate staff-update and MFA authentication changes; those are outside this alignment.
