# Staging clinical QA — 4 December 2026

Status: Executed browser pass complete with failures, blocked tests and outstanding security coverage; not a release sign-off. Findings were collected through the staging UI, not inferred from local unit-test results. No application fixes, deployments, permission changes or staff-membership changes were made during this run.

## Environment and fixture

- Frontend: https://app.staging.carivahealth.com/
- Contract: `.docs/openapi.json`; access baseline: `docs/patient-data-access-policy.md`.
- Contract SHA-256: `fab4ebfdf015e14ba33c67118a0c2bd08494b74d58bf3ecb25490218f9e0eee3`.
- Tenant: Syonagency Clinic; operational branch: Main branch; encounter timezone: Africa/Lagos.
- Roles exercised: receptionist, medical officer, tenant admin and branch admin. The originally supplied doctor account was a branch admin; the replacement account was verified as a medical officer.
- Synthetic patient: Nneka Okafor, born 18 May 1992, patient number `CAR/SC-AKU-002/2`, UID `e0116358-d026-4e91-bc44-8aa575438d35`.
- Test encounter: `ENC/2026/000001`, outpatient, Initial assessment, assigned to Abiola Adesina Olumide. Its reason explicitly identifies synthetic staging QA.
- Patient link: https://app.staging.carivahealth.com/patients/e0116358-d026-4e91-bc44-8aa575438d35?tab=encounters
- No contact details or government identifier were added; no pre-existing patient's clinical records were modified.

## Findings

### QA-001 — Allergy risk editor remains on loading skeleton

Severity: High. Observed repeatedly; root cause not established.

1. Sign in as the medical officer and open the test encounter.
2. Choose View allergy list; wait until the current risk list and review history are visible.
3. Choose Record risk.

Actual: Record allergy risk opens but retains the Loading allergy editor skeleton. A targeted wait for the substance field timed out. Closing/reopening and page reloads did not reliably recover this workflow. The final retry first waited for the underlying allergy list to load and still remained on the skeleton during independent report preparation. No retry or request-failure message was presented. The earlier Review allergy list editor also stalled, but eventually loaded after a reload and its review was saved successfully.

Expected: Render the editable form when its required reads finish, or show an actionable error/access state. A disabled or unresolved query must not leave the editor permanently loading.

Impact: Risk creation could not be completed, so risk editing, correction, reaction handling and invalidation of a previous no-known-allergies review remain blocked. The successful review flow is not evidence that risk writes pass.

### QA-002 — Empty clinical note produces duplicate-key render error

Severity: Medium. Reproduced twice.

1. Open Write note in an in-progress encounter.
2. Leave Clinical note empty and choose Save draft.

Actual: No useful validation message appears. The browser logs `https://svelte.dev/e/each_key_duplicate`. The second reproduction was logged at `2026-12-04T16:41:05.121Z`. Filling meaningful text subsequently allowed the draft to save; an empty saved record was not observed.

Expected: Show a clear required-content error without a rendering exception. Check validation messages and keyed error rendering before assigning a root cause.

### QA-003 — Allergy review embeds a different timezone

Severity: Medium. Confirmed with the same saved review.

1. Open Review allergy list from the encounter.
2. Read the embedded allergy summary and Reviews tab.
3. Compare the review with its display in the encounter's Allergies tab.

Actual: The encounter shows Africa/Lagos and `4 Dec 2026, 15:10`; the embedded review form says UTC and shows `4 Dec 2026, 14:10` for the same review.

Expected: Propagate the encounter's display timezone consistently into the embedded list, summary and history. Keep the original stored timestamp unchanged.

### QA-004 — Patient directory displays rows with zero results

Severity: Low. Confirmed across the supplied roles.

Actual: The patient table displayed one existing patient while the footer said `0 results`; after synthetic registration, two rows were displayed while the footer still said `0 results`. Encounter pagination correctly displayed `1–1 of 1`.

Expected: Patient-directory totals and paging reflect the authoritative response's count. This also needs verification with more than one page of data.

### QA-005 — Internal Error screen observed after reconnect

Severity: Medium, provisional; trigger unconfirmed.

After the browser transport disconnected during draft-discard verification, reconnecting showed `200` and `Internal Error` behind the still-open encounter modal. A page reload recovered the patient workspace. No corresponding console error was returned on reconnect. This is an observed recovery issue, not proof of a particular discard/backend failure. Reproduce independently with route-error and request evidence before assigning a root cause.

## Verified results

| Area                 | Executed checks                                                                                                                                                                             | Result                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Authentication       | Sign-in for all supplied roles; corrected medical-officer role verified                                                                                                                     | Pass                                                                                  |
| Receptionist         | Quick registration, identity match check, synthetic patient receipt                                                                                                                         | Pass                                                                                  |
| Encounter            | Create outpatient encounter, retain visit reason/type and creator, assign practitioner, creation and assignment history                                                                     | Pass                                                                                  |
| Role UI boundaries   | Receptionist/branch admin have no clinical tabs/actions; medical officer has clinical tabs; tenant admin sees demographics without branch context and cannot use encounter operations there | Pass for observed UI; direct API authorization not tested                             |
| Vitals validation    | Empty submission rejected; systolic-only submission requires diastolic                                                                                                                      | Pass                                                                                  |
| Vitals persistence   | Saved 118/76 mmHg, pulse 72, respirations 16, temperature 36.7 C, SpO2 98%, weight 68.4 kg, height 165 cm; correct units, recorder and Lagos display time                                   | Pass                                                                                  |
| Clinical note        | Draft save, reopen/edit, version 1 to 2, unsaved-close warning and Keep working                                                                                                             | Pass                                                                                  |
| Finalization         | Explicit confirmation, version 3 finalized text retained, edit/discard/finalize actions removed                                                                                             | Pass                                                                                  |
| Draft lifecycle      | Completion action absent while an active draft exists                                                                                                                                       | Pass for UI; direct completion rejection not tested                                   |
| Draft discard        | A second intentionally created draft was submitted for discard with a reason; after reload it was absent from the active list and the final assessment remained                             | Pass for active-list removal; retained discarded detail/history not verified          |
| Diagnosis catalogue  | ICD-11 lookup by code 6B00 and by name Chronic insomnia, release 2026-01                                                                                                                    | Pass                                                                                  |
| Diagnosis update     | Anxiety certainty provisional to confirmed; supporting notes cleared                                                                                                                        | Pass                                                                                  |
| Primary replacement  | Explicit confirmation required; insomnia became primary and anxiety became secondary                                                                                                        | Pass                                                                                  |
| Diagnosis correction | Empty reason rejected; insomnia entered-in-error retains reason/time, loses edit actions, becomes secondary; anxiety is not automatically promoted                                          | Pass                                                                                  |
| Allergy assessment   | Empty list labelled Not assessed, not assumed NKA; explicit NKA review saved and survived reload; author/source/notes and encounter review visible                                          | Pass                                                                                  |
| Closure              | Explicit confirmation, Completed survives page reload, end time and actor retained in history                                                                                               | Pass                                                                                  |
| Closed encounter     | Vitals, diagnoses, finalized note body and allergy review remain readable; write and assignment actions removed                                                                             | Pass for UI; direct API mutation denial not tested                                    |
| Patient history      | Patient-level vitals retain source branch, encounter, timezone, values and attribution after closure; patient-level allergy review remains readable                                         | Pass for one-branch fixture                                                           |
| Tabs and layout      | Overview and Vitals scroll into view; header/footer stay fixed while body scrolls; borders and side padding retained                                                                        | Pass at 1440 by 1000 and 390 by 844 for encounter details; mobile editors not covered |

## Record references and final-state checks

- Vitals receipt: `e57a1097-3798-43c5-aa6f-34446b91fa37`.
- Generalised anxiety disorder: `baba13b2-510f-4bfb-94d5-7bec72767529`, confirmed, active, secondary after replacement.
- Chronic insomnia: `b62dd4cd-92c4-4c45-ac67-12d6a2c40ca4`, retained as entered in error, with the synthetic QA correction reason.
- Final note: Initial assessment — staging QA; finalized version 3.
- Discard fixture: Draft discard verification — staging QA; absent from active list after reload.
- Allergy state: No known allergies based on an explicit synthetic interview review; no risk creation confirmed.
- Encounter: completed at `4 Dec 2026, 17:55` Africa/Lagos by Abiola Adesina Olumide. Completed state, source data and clinical read-only state verified after reload. No test encounter was left open by this run.

## Outstanding coverage

- Allergy risk CRUD/correction/reactions and invalidation of NKA are blocked by QA-001.
- Verify discarded draft detail/reason and privacy from a second clinical author.
- Cross-tenant isolation, cross-branch reads/writes, inactive/out-of-branch practitioner rejection, and branchless clinical readers need appropriate fixtures/accounts. The observed tenant had one branch.
- Direct API permission denial, revision conflicts/concurrent editors, idempotent retries, uncertain-save recovery, access/session changes, and network-error UI were not tested in this browser pass.
- Full numeric/date boundary matrices, multiple-page pagination, all encounter classes, appointment handover and discontinuation were not tested.
- Mobile clinical editors need testing after the allergy blocker is fixed. Encounter details, active-tab scrolling and header/body/footer boundaries were checked at 390 by 844; the temporary viewport override was reset afterward.
- Consent records, activity timeline, NIN verification and global file uploads remain outside this QA scope.

Recommendation: Fix and retest the high-severity allergy editor issue and the reproduced note validation error before treating this clinical slice as ready. This report does not claim FHIR conformance or clinical safety certification.

## Fix follow-up — 5 December 2026

Changes are local and uncommitted; staging has not been redeployed or retested. Original observations above remain the audit record.

| Finding | Change                                                                                                                                                                                                                                                     | Verification status                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| QA-001  | Track data, pending, fetching and error for every required allergy-editor query eagerly, following the permission editor pattern, instead of short-circuiting access across separate observers. Preserve the saved baseline and dirty form during refresh. | Candidate loading fix; staged-resolution-order and refresh browser regressions added. Live verification still required. |
| QA-002  | Remove duplicate blank-content validation in the note schema; shared packages/ui form errors deduplicate identical messages before keyed rendering.                                                                                                        | Empty/whitespace node regressions pass; shared rendered-error browser regression added.                                 |
| QA-003  | Pass the encounter timezone through the allergy review form to its embedded patient list, summary and event history.                                                                                                                                       | Included in component compilation/type checks; staging retest required.                                                 |
| QA-004  | Keep pagination metadata reactive at the patient-table call site instead of destructuring its getter before the initial request completes. Mark the search-only Superform as intentionally unvalidated.                                                    | Async initial-load and refresh browser regression added; staging retest required.                                       |
| QA-005  | No speculative change to global error handling. Retest after QA-002 and capture route/request evidence if it recurs.                                                                                                                                       | Open; trigger remains unconfirmed.                                                                                      |

Focused server regression run: **76 tests passed across four files** covering allergies, clinical notes, diagnoses and allergy editor mutation handling. Shared UI package build passed. The installed headless Chromium process exited before the new browser regressions could execute; no browser-test pass is claimed. Local frontend and backend were not running when live local checks were attempted.

Final local checks: tenant and platform `svelte-check` both passed with **0 errors and 0 warnings**. Changed application/shared UI files passed ESLint, and `git diff --check` passed. The shared UI check passed with **0 errors and 2 pre-existing `getRowId` warnings** in the data table. Validation also exposed the earlier logo's direct-package import problem; a shared brand index export now resolves those imports consistently in both apps. No staging deployment was performed.
