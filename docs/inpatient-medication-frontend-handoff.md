# Frontend handoff: admissions, ward prescribing and medication administration

Date: 25 December 2026
Status: Plan. The API it relies on is proposed, not built.
Reviewed against: `cariva` `6d52f83`, `cariva-server` `fdccea5`.
Backend counterpart, which owns the contracts: [inpatient-medication-backend-handoff.md](inpatient-medication-backend-handoff.md).
Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md).

## Goal

Give nurses one screen that shows which doses are due and lets them record what happened. To get there, staff must be able to admit a patient, assign a bed and write a prescription with a proper schedule.

**Not in this handoff:** dispensing, stock, payment, the walk-in queue and offline recording.

## Build order

| ID  | Slice                                         | Needs                |
| --- | --------------------------------------------- | -------------------- |
| F0  | Clean up unfinished screens and route guards  | None                 |
| F1  | Let doctors and nurses start visits           | B1                   |
| F2  | Estimated age                                 | B2                   |
| F3  | Direct identity corrections                   | B3                   |
| F4  | Choose who collected a specimen               | B4                   |
| F5  | Admissions page, admit and discharge          | B1, B5, B7           |
| F6  | Beds: assign, transfer, release               | B6                   |
| F7  | Prescription schedule, routes and local names | B8, B10, B11         |
| F8  | Stop a prescription                           | B9                   |
| F9  | Several drugs at once                         | B12                  |
| F10 | Medication round page                         | B13, B14             |
| F11 | Medication chart in the encounter             | B13, B15             |
| F12 | Doses-due dashboard widget                    | B14, dashboard shell |

F0 can start today. F1 to F4 can run alongside F5 and F6.

Do not start a slice from this document alone. Wait for the merged backend route, refresh `.docs/openapi.json`, and build against that. If the two differ, the published contract wins.

## Rules for every slice

- `packages/ui` directs the design. Use its components, spacing and type. Do not restyle them locally or add a new look.
- F5, F6, F10 and F11 are new screens. Sketch them with the `packages/ui` components and get approval before building.
- Gate pages, buttons, requests and submissions by permission and by the server's `allowed_actions`. No role-name checks.
- Follow the existing patterns: central modals, `fetch-key-factory.ts`, scoped TanStack queries, one store per mutation, retries that reuse the same `Idempotency-Key`.
- Every section has its own skeleton, empty state and error state, using `Skeleton` and `EmptyState`.
- Show times in the branch timezone.
- No code comments, small diffs, and leave changes uncommitted for review.

---

## Part 1: fixes for Nigerian care

### F0. Clean up

**Hide until they work**

| What                                              | Where                                                                                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Consents and Timeline tabs                        | `patients/[id]/components/patient-record.svelte`. Remove `consents` and `timeline` from `patientTab` too, so old links fall back to Demographics |
| Recent Login History and "Force sessions logout"  | `staff/components/login-attempts.svelte`. The button has no action. It also contains a leftover `$inspect(email)`                                |
| Recent Actions                                    | `staff/components/staff-recent-actions.svelte`                                                                                                   |
| Audit Logs, Notifications and Settings menu links | `configs/menu-items.ts`. Each page only shows its own name                                                                                       |
| Postal code                                       | Registration and profile edit forms. Keep showing a saved value                                                                                  |

**Fix**

- `LABORATORY` and `INVESTIGATIONS` are missing from `allRoutes()` in `configs/routes.svelte.ts`. The layout therefore never checks permission for those two pages and relies on each page's own check. Add them, and add every new route here too.
- Laboratory and Clinical follow-up share the Healthcare Services icon. Give each its own, and move Dashboard to the top of the menu.

### F1. Start visits

No new screen. The Create encounter button is already gated by `encounters.create`, so it appears once B1 is seeded.

After quick registration, add **Start visit** beside Book appointment, shown to anyone with `encounters.create`. Today a walk-in's next step is only to book an appointment or view the patient.

### F2. Estimated age

- In registration, add a choice under Date of birth: "I know the date" or "Estimate the age".
- An estimate takes a number and years or months.
- Show estimated patients as "About 45 years" everywhere. Never show the stored placeholder date as if it were real. `patientAge` and `patientDate` are the places to change.
- In the match review, label each date as exact or estimated.

### F3. Identity corrections

- Rename the button to **Correct identity details** for users with `patient_corrections.apply`.
- `applied`: refresh the patient and say the details were updated.
- `pending_review`: say "This change needs review before it appears", and link to Requests. Do not guess or show a reason.

### F4. Specimen collector

In `care-action-form.svelte`, replace the "I collected this specimen myself" checkbox with a choice: "I collected it" or "Someone else collected it". The second shows a searchable staff field. Copy the "Specify who took the measurements" pattern in `vitals-form.svelte`.

---

## Part 2: admissions

### F5. Admissions page

New route `/(protected)/admissions`, menu item **Admissions**, gated by `admissions.read`.

- List current inpatients: patient, ward and bed, attending doctor, admitted date.
- Filters: ward, "Waiting for a bed", current or discharged. Search by name or patient number.
- A row opens the patient's stay in the existing encounter sheet.
- Use cards on phones and the shared `DataTable` on wide screens.

**Admit** goes in two places, gated by `admissions.create`: the encounter sheet footer and the patient page.

- Fields: where the patient came from, attending doctor, reason. Add a bed field only for users with `beds.manage`.
- If the patient has an open visit, the user also needs `encounters.close`. Without it, explain that the visit must be closed first or a doctor must admit the patient.
- From an open visit, say plainly: "This completes the current visit and starts a hospital stay." Send `source_encounter_uid`.
- If note drafts block it, link to them.

**Discharge** needs `discharge.create`.

- Ask for the outcome, using the server's list, and confirm.
- Name what blocks it: open sessions or note drafts.
- `deceased`, `absconded` and `against_medical_advice` need a second confirmation.

### F6. Beds

- On the Wards page, make bed tiles buttons. A free bed offers **Assign patient**. An occupied bed shows the patient to users with `admissions.read`, and offers **Transfer** or **Release** to users with `beds.manage`.
- Bed state is shown by colour alone today. Add the state as text or an icon.
- For a gender policy conflict, show the ward's rule and ask for a reason. Do not hide the bed.
- For `BED_OCCUPIED` or `BED_ASSIGNMENT_CHANGED`, refresh the beds and keep the form open.
- Refresh facility, admission and patient overview queries after each change.

---

## Part 3: prescribing

### F7. Schedule, routes and names

Replace the free-text Frequency field in `prescribe-form.svelte`:

1. **How often:** OD, BD, TDS, QDS, Every few hours, Once now, When needed, Other times. Load these from the options endpoint.
2. **Times:** filled in from the choice and editable.
3. **First dose:** now, or a set time.
4. **For how long:** days or weeks. "Until stopped" appears only for inpatients.

- "When needed" asks for the reason, the shortest gap and the most doses in 24 hours.
- Before saving, show it in words: "1 tablet by mouth, 3 times a day at 08:00, 14:00 and 20:00, for 5 days. First dose today, 14:00."
- Route and unit lists come from the chosen product.
- Show the local name first: "Paracetamol (acetaminophen) 500 mg".
- Orders without a schedule show "No dose times. Write a new order to give this on the ward."

### F8. Stop

Add **Stop** to the prescription details, shown when `allowed_actions` has `stop`. Ask for a reason and confirm. Keep the three actions apart in the wording:

| Action           | Use when                                           |
| ---------------- | -------------------------------------------------- |
| Stop             | The patient has started it and should not continue |
| Cancel           | No dose was given                                  |
| Entered in error | The order was a mistake                            |

### F9. Several drugs

Let the doctor add drugs to a list, then review and save them together with one allergy check.

- Each drug can be edited or removed before saving.
- If the server rejects one, mark that row and keep the rest.
- The allergy token lasts 15 minutes. If it expires, keep the list and ask for a fresh check.

---

## Part 4: medication administration

### F10. Medication round

New route `/(protected)/medication-round`, menu item **Medication round**, gated by `patients.read`, `prescriptions.read`, `allergies.read` and `medication_administrations.read`. Design it for a phone first, since nurses will use it at the bedside.

**List**

- Group doses by patient, in ward and bed order. Show overdue first, then due, then upcoming.
- Filters: ward, state and time. Remember the ward for that user.
- Each dose shows time, drug, dose, route and state.
- The main button is **Give**. A menu holds Withhold, Refused and Missed.
- As-needed drugs sit in a separate section, with the last dose and when the next is allowed.
- Refresh every minute while the page is open, and when the user returns to it. Show "Updated 14:02".

**Recording a dose**

- Use a sheet on every screen size.
- Keep the patient's name, patient number, bed and allergies fixed at the top.
- Show the order in full, then the dose given, filled in from the order.
- Time defaults to now. "Enter an earlier time" opens a time field, as in the vitals form.
- Ask for a reason when the outcome or dose needs one. "Other" needs a note.
- If allergies changed since the order, show the change and ask the nurse to confirm before Save works.

**Safety rules for the screen**

- Never mark a dose as given until the server confirms it. No optimistic updates.
- If the connection drops while saving, say "We could not confirm this was saved", keep the entry and retry with the same key. Do not suggest it was or was not saved.
- If someone else already recorded the dose, show who and when.
- No "give all" button.
- "Overdue" is a state, not a record. Do not write that a dose was missed unless a person recorded it.
- If the list fails to load, show an error. Never show "No doses due".
- Do not use colour alone for a state.

### F11. Medication chart

Add a **Medication chart** tab to the encounter sheet, gated by `medication_administrations.read`.

- One section per drug, with its doses by day: time, outcome, dose, staff member and reason.
- Label late entries: "Given 14:05, entered 16:30".
- Keep entries marked in error visible, struck through, with the reason.
- **Correct entry** needs `medication_administrations.correct`. It asks for a reason and can record the right entry in the same step.
- The chart stays readable after discharge.

### F12. Dashboard widget

Build this after the shared dashboard frame, following the approved layout. Add **Doses due** to the widget list, shown to users with the Medication round permissions. Show due and overdue counts, with red only for overdue, and link to the round. For nurses, place it first in the main column.

---

## Check before calling it done

- Each screen with the permission, without it, and with a blocked override.
- Loading, empty, error, no branch assigned, and session change.
- Phone at 390 px wide and desktop at 1440 px.
- Keyboard use, visible focus and screen-reader names for every dose action.
- Two browsers recording the same dose.
- Connection lost while saving, then retried.
- A full run with fictional patients: admit, assign a bed, prescribe, give, withhold, correct, stop, discharge.

Still open from the 4 December staging QA: the allergy form that stayed on its loading skeleton (QA-001). The fix has not been retested on staging. Retest it before F7 and F10, because both rely on allergies.

## Decisions needed

These are listed in the backend handoff. The ones that change these screens are the drug round times, the overdue window and the withhold and missed reasons. Confirm them with the pilot's nurses before F10 is sketched.
