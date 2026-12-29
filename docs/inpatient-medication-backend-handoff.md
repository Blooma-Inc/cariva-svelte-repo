# Backend handoff: admissions, ward prescribing and medication administration

Date: 25 December 2026
Status: Proposed contract. Nothing in this document is implemented yet.
Reviewed against: `cariva-server` `fdccea5`, `cariva` `6d52f83`.
Frontend counterpart: [inpatient-medication-frontend-handoff.md](inpatient-medication-frontend-handoff.md).
Access baseline: [CARIVA-ACCESS-001](patient-data-access-policy.md).

## Goal

Let a ward record what each admitted patient actually receives against their prescription. That needs three things the backend does not have yet: a way to put a patient in a bed, prescriptions with a schedule the system can read, and a record of each dose.

This handoff also covers the smaller fixes for how Nigerian hospitals work.

**Not in this handoff:** dispensing, stock, payment and HMO codes, the walk-in queue, infusion rates, witness signatures for controlled drugs, and automated allergy or interaction checks.

## Build order

Build top to bottom. Each row is one reviewable change.

| ID  | Slice                                                 | Depends on | Unblocks |
| --- | ----------------------------------------------------- | ---------- | -------- |
| B1  | Default permissions for starting visits and admitting | None       | F1, F5   |
| B2  | Estimated age at registration                         | None       | F2       |
| B3  | Direct identity corrections                           | None       | F3       |
| B4  | Specimens collected by someone else                   | None       | F4       |
| B5  | Admission list with patient, ward and bed             | None       | F5       |
| B6  | Assign, transfer and release a bed                    | B5         | F6       |
| B7  | Admit straight from a visit                           | B5, B6     | F5       |
| B8  | Structured dose schedules                             | None       | F7       |
| B9  | Stop a prescription                                   | None       | F8       |
| B10 | Injections and other routes                           | B8         | F7       |
| B11 | Nigerian drug names and local products                | None       | F7       |
| B12 | Several drugs in one submission                       | B8         | F9       |
| B13 | Administration records                                | B7, B8, B9 | F10, F11 |
| B14 | Doses-due list and counts                             | B13        | F10, F12 |
| B15 | Correct a wrong entry                                 | B13        | F11      |

B1 to B4 can run alongside B5 to B7. Do not start B13 until B8 and B9 are merged.

## Rules for every slice

- Permissions decide access. Add no role-name checks. New permissions go in `permissions_metadata.py` and `roles_permission_matrix.py`, and through the existing seeder.
- Every guarded route keeps its plain-language `Requires ...` description.
- Mutations follow the prescriptions pattern: UUID `Idempotency-Key`, `expected_revision`, row locks, an append-only event with before and after snapshots, and exact replay.
- Clinical responses send `Cache-Control: no-store`.
- Derive tenant, patient, stay and actor on the server. Never accept them from the client.
- Store times in UTC. Work out schedules in the branch timezone, and reject the request if the branch has no valid timezone.

---

## Part 1: fixes for Nigerian care

### B1. Default permissions

By default only `receptionist` holds `encounters.create` and `admissions.create`.

| Permission                | Add to                                                     |
| ------------------------- | ---------------------------------------------------------- |
| `encounters.create`       | `psychiatrist`, `medical_officer`, `psychologist`, `nurse` |
| `admissions.create`       | `psychiatrist`, `medical_officer`                          |
| `wards.read`, `beds.read` | `psychiatrist`, `medical_officer`                          |

Doctors need the last row to filter admissions and doses by ward. They cannot read wards today.

Receptionists keep both. Seeding restores matrix defaults on managed roles, and leaves custom roles and user overrides alone.

Also fix `PERMISSIONS_METADATA`: the display names for `PATIENT_REGISTER` and `PATIENT_REGISTRY_SEARCH` are swapped.

### B2. Estimated age

`patients.date_of_birth` is required and exact, so staff must invent a date when the patient does not know it.

- Add `patients.birth_date_precision`: `exact` (default, and for all existing rows) or `estimated`.
- In the registration and check-existing `bio`, accept exactly one of `date_of_birth` or `estimated_age: {value, unit}`, where `unit` is `years` (0 to 120) or `months` (0 to 23).
- For an estimate, store 1 January of the estimated birth year. For months, store the first day of the estimated birth month.
- Return `birth_date_precision` wherever `date_of_birth` is returned.

Four places compare the date exactly and must change together:

| Place                      | Change when either side is estimated                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `find_possible_matches`    | Match name and gender, with birth dates within 5 years                                                            |
| `registration_fingerprint` | Leave the birth date out of the lock key, so an exact and an estimated registration of one person still serialize |
| `ensure_patient_identity`  | Accept a birth date within 5 years                                                                                |
| Correction `matches`       | Same rule as `find_possible_matches`                                                                              |

Taking the birth date out of the lock key only for estimates would let the two registrations take different locks. Use one key without the birth date for both.

Replacing an estimate with a real date goes through identity correction (B3). Applying a new `date_of_birth` there sets the precision to `exact`.

Unidentified emergency patients are a separate piece of work. They need a way to merge into an existing record later, which does not exist yet.

### B3. Direct identity corrections

Today every name, date of birth or gender fix waits for a Blooma platform reviewer.

Keep `POST /patients/{patient_uid}/identity-correction-requests`. When the caller holds the new `patient_corrections.apply` permission, apply the change at once if all of these are true:

- the patient is linked to this tenant only;
- the change does not touch NIN;
- the corrected identity matches no other patient.

Otherwise create a pending request, as now.

Row-level security on `patient_tenant_links` hides other tenants' links, so a normal query cannot check the first condition and would always pass. Use a narrow database function that returns only true or false, and test it with a patient linked to two tenants.

- Add `outcome` to the response: `applied` or `pending_review`.
- An applied correction is stored as `approved`, with the caller as decider, and writes the same encrypted audit record.
- Grant `patient_corrections.apply` to `tenant_admin`, `branch_admin` and `records_officer`. Receptionists keep requesting.

**Privacy:** `pending_review` must not say why. Return the same message in every case. Staff could still guess that a patient is known to another hospital, though never which one. This is listed under Decisions needed.

### B4. Specimens collected by someone else

`CollectSpecimen.collected_by_self` only accepts `true`, so a specimen taken by a nurse cannot be recorded truthfully.

- Accept `collected_by_self: false` with a required `collector_uid`.
- The collector must be active staff with an active assignment to the source branch. They do not need laboratory permissions.
- Store the recorder separately. `SpecimenItem` already returns `recorder_uid` and `recorder_name`, but both are copied from the collector.
- Add `GET /investigations/branch/{branch_uid}/collectors`, returning only UID and display name, searchable and paginated. Follow the vitals `performers` route. Requires `patients.read`, `investigations.read` and `laboratory.process`.

---

## Part 2: admission basics

What exists: create, list, read and discharge. The `bed_assignments` table exists and discharge already releases a bed, but nothing ever creates an assignment.

### B5. Admission list

Extend `AdmissionItem`, used by the list and detail routes:

```json
{
  "patient": { "uid": "...", "display_name": "Musa Garba", "patient_no": "CAR/SRH/0512" },
  "attending": { "uid": "...", "display_name": "Amina Bello" },
  "current_bed": {
    "assignment_uid": "...",
    "bed_uid": "...",
    "bed_label": "Bed 4",
    "ward_uid": "...",
    "ward_name": "Male ward",
    "assigned_at": "2026-12-25T08:10:00Z"
  },
  "allowed_actions": ["assign_bed", "transfer_bed", "release_bed", "discharge"]
}
```

- `current_bed` is null when no bed is assigned.
- Add filters `ward_uid` and `has_bed`.
- Make `q` match patient name and patient number. Today it only matches admission number, encounter number and reason.
- Avoid one query per row.

Admissions and facility routes use `validate_access`, which checks for the `tenant_admin` role by name. Move them to `validate_permission_access`, which uses `branches.manage`. Tenant admins already hold that permission. Confirm the effect for branch admins, who do not.

### B6. Beds

| Method and path                                                    | Requires                         |
| ------------------------------------------------------------------ | -------------------------------- |
| `POST /admissions/branch/{branch_uid}/{admission_uid}/bed`         | `admissions.read`, `beds.manage` |
| `POST /admissions/branch/{branch_uid}/{admission_uid}/bed/release` | `admissions.read`, `beds.manage` |

Assign or transfer body: `{bed_uid, expected_assignment_uid, policy_override_reason}`. `expected_assignment_uid` is null for a first bed. Release body: `{expected_assignment_uid, reason}`.

- The admission must be active. The bed must be active, in service, unoccupied and in an active ward.
- A transfer closes the old assignment as `transferred` and opens the new one in the same transaction. The old bed moves to `cleaning` if it was in service, as discharge does.
- Release is for a mistaken assignment. It ends as `correction` and leaves the bed in service.
- If the ward's gender policy does not match the patient, return 409 unless `policy_override_reason` is given.
- Lock the stay, then the admission, then the open assignment, then the beds. Discharge already locks in this order. A transfer locks its two beds in UID order.
- Partial unique indexes already allow only one open assignment per bed and per admission. Turn those database errors into the codes below.

Errors (409): `BED_UNAVAILABLE`, `BED_OCCUPIED`, `BED_ASSIGNMENT_CHANGED`, `BED_GENDER_POLICY`, `ADMISSION_NOT_ACTIVE`.

### B7. Admit from a visit

Admission currently fails while the patient has an open visit in the branch, so staff must close the visit first and then admit as a separate step.

Add two optional fields to `CreateAdmissionPayload`: `source_encounter_uid` and `bed_uid`. In one transaction, `EncounterService.convert_to_admission()`:

1. locks and completes the source visit;
2. creates the admission and its stay;
3. assigns the bed, if one was sent.

- Also requires `encounters.close` when a visit is sent, and `beds.manage` when a bed is sent.
- Doctors do not hold `beds.manage`, so they admit without a bed and a nurse assigns it.
- Receptionists do not hold `encounters.close`, so they can only admit a patient who has no open visit.
- `create` passes the whole payload into `Admission(...)`. Leave `bed_uid` out of it.
- Note drafts on the visit block it with `ENCOUNTER_HAS_NOTE_DRAFTS`.
- Save `source_encounter_uid` on the admission.
- If any step fails, nothing changes.

---

## Part 3: prescribing

### B8. Structured schedules

`frequency` is free text, so no dose time can be worked out from it. Add a `schedule` object to `Prescribe` and store it in `regimen`.

| `kind`      | Fields                                                  | Example                                                                   |
| ----------- | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| `times`     | `times` (branch local, `HH:MM`), `every_days` (1 to 90) | TDS: `["08:00","14:00","20:00"]`, `1`. Depot injection: `["10:00"]`, `28` |
| `interval`  | `interval_hours` (1 to 72)                              | Every 8 hours from the first dose                                         |
| `once`      | None                                                    | One dose at `starts_at`                                                   |
| `as_needed` | `reason`, `min_interval_hours`, `max_doses_24h`         | Pain, 6, 4                                                                |

- Every schedule has `starts_at` with an offset. "Now" is the current time.
- Allow an empty duration ("until stopped") only when the encounter is an inpatient stay or session. It stays required elsewhere.
- Return computed `ends_at`, or null. `once` takes no duration.
- The server writes `frequency` and `dosage_text` from the schedule. Clients stop sending `frequency`.
- `GET /medication-catalogue/options` returns the shortcuts and their suggested times, so OD, BD, TDS and QDS are not hard-coded in the frontend.

**Never build a schedule from old `frequency` text.** Existing orders keep `schedule: null`, stay readable and never produce doses. Staff write a new order for the ward.

### B9. Stop a prescription

`cancel` requires that no dose was given. There is no way to stop a drug the patient has already started.

`POST E/prescriptions/{prescription_uid}/stop` with `{expected_revision, reason}`. `E` is `/encounters/branch/{branch_uid}/{encounter_uid}`.

- New status `stopped`. It takes effect at the server time of the request.
- New permission `prescriptions.stop`, granted to `psychiatrist` and `medical_officer`. Also requires `encounters.read` and `prescriptions.read`.
- Extend the checks `ck_prescription_status` and `ck_prescription_event_operation`.
- After B13, `cancel` also returns `PRESCRIPTION_HAS_ADMINISTRATIONS` if a dose was recorded as given. Keep the existing confirmation, since a dose may only be on paper.
- Marking an order entered in error keeps any recorded doses visible.

### B10. Routes and forms

`Route`, `DoseUnit` and the import's `FORMS` map only allow oral tablets, capsules and liquids.

- Routes to add: intravenous, intramuscular, subcutaneous, inhaled, topical, rectal, eye, ear.
- Units to add: mg, g, microgram, international unit, ampoule, vial, puff, drop, application.
- Each form lists the routes and units it allows. The server keeps rejecting other combinations.
- An IV drug is recorded as a dose with free-text instructions. Do not calculate or imply an infusion rate.
- `read_export` also hard-codes oral only. Change it together with `FORMS`.

### B11. Nigerian names and local products

The current export has 11,223 products. Searching it for paracetamol, salbutamol, frusemide, glibenclamide, benzhexol, co-trimoxazole, lignocaine, chlorphenamine, artesunate or oral rehydration salts finds nothing.

1. **Names.** Add a `drug_alias` table linking a local name to an RxNorm ingredient code. Search matches the alias as well as the product name. Return `matched_alias`, so staff see "Paracetamol (acetaminophen) 500 mg".
2. **Local products.** Let an approved file add products RxNorm does not carry, such as artesunate injection. Use the system `urn:cariva:medication-product`, never an RxNorm code. Record who approved each product and the source. A NAFDAC number is optional and must not be guessed.

A pharmacist has to approve both lists. Engineering builds the import and does not write the clinical content.

### B12. Several drugs at once

`POST E/prescriptions/batch` with 1 to 20 items, one allergy revision, one token and one acknowledgement.

- All items save or none do. Item errors return the item's index.
- Items share a `group_uid`. Each remains its own prescription.
- `uq_prescription_request` allows one event per tenant, actor and key, so one key cannot cover several rows. Store a batch receipt, and give each item's event a key derived from the batch key and item position.

---

## Part 4: medication administration

### Permissions

| Permission                           | Default roles                              |
| ------------------------------------ | ------------------------------------------ |
| `medication_administrations.read`    | `nurse`, `psychiatrist`, `medical_officer` |
| `medication_administrations.record`  | `nurse`, `psychiatrist`, `medical_officer` |
| `medication_administrations.correct` | `nurse`, `psychiatrist`, `medical_officer` |

Do not reuse `medications.update` or `medications.manage`. The prescribing docs already say those grants give no clinical authority.

### B13. Administration records

New branch-scoped table `medication_administrations`, with row-level security and an append-only event table.

| Field                                                                           | Notes                                                     |
| ------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `prescription_uid`, `encounter_uid`, `admission_uid`, `patient_tenant_link_uid` | Set by the server                                         |
| `scheduled_for`                                                                 | The dose slot. Null for an as-needed dose                 |
| `outcome`                                                                       | `given`, `withheld`, `refused`, `missed`                  |
| `occurred_at`                                                                   | When it was given, or when the decision was made          |
| `recorded_at`                                                                   | Server time                                               |
| `dose_value`, `dose_unit`, `route`                                              | Required for `given`, otherwise null                      |
| `performer_uid`, `performer_name`                                               | The signed-in user                                        |
| `reason_code`, `note`                                                           | See below                                                 |
| `medication`, `ordered_dose`                                                    | Snapshots from the order                                  |
| `is_late_entry`                                                                 | `recorded_at` is more than 60 minutes after `occurred_at` |
| `status`, `revision`, `replaces_uid`                                            | `status` is `recorded` or `entered_in_error`              |

Add a partial unique index on `(prescription_uid, scheduled_for)` where `status = 'recorded'` and `scheduled_for` is not null. This is what stops two nurses recording the same dose.

`POST E/prescriptions/{prescription_uid}/administrations`. `E` is the encounter that holds the order.
Requires `encounters.read`, `prescriptions.read`, `allergies.read` and `medication_administrations.record`, plus active staff with an active assignment to the branch.

```json
{
  "expected_prescription_revision": 1,
  "scheduled_for": "2026-12-25T13:00:00Z",
  "outcome": "given",
  "occurred_at": "2026-12-25T13:12:00Z",
  "dose_value": "1",
  "dose_unit": "tablet",
  "route": "oral",
  "reason_code": null,
  "note": null,
  "allergies_acknowledged": true
}
```

**Which orders count.** Orders with a schedule, written on the patient's current stay or one of its sessions. An order from the visit before admission does not carry over. The doctor writes it again for the ward.

**Checks**

- `scheduled_for` must be a real slot of that order. For an as-needed order it must be null.
- `occurred_at` cannot be in the future, before admission or before the order started.
- `dose_unit` and `route` must match the order.
- The dose cannot be higher than ordered (`ADMINISTRATION_DOSE_EXCEEDS_ORDER`). Change the order instead. A lower dose needs a reason.
- Giving a scheduled dose more than 60 minutes early needs a reason.
- An as-needed dose must respect the minimum interval and the 24-hour maximum. Check under a lock on the prescription.
- A stopped order, or a discharged stay, accepts late entries only for a time before it stopped. Allow them for 24 hours.
- If the allergy list has changed since the order was written, `allergies_acknowledged` must be true.

**Reasons**

| Outcome                          | Codes                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `withheld`                       | `clinical_decision`, `nil_by_mouth`, `observations_out_of_range`, `awaiting_review`, `drug_unavailable`, `other` |
| `refused`                        | `patient_refused`, `carer_refused`, `other`                                                                      |
| `missed`                         | `drug_unavailable`, `patient_absent`, `staff_unavailable`, `overlooked`, `other`                                 |
| `given`, when a reason is needed | `partial_dose`, `given_early`, `other`                                                                           |

`other` needs a note. `drug_unavailable` matters here, because families often buy the drugs. Confirm the list with pilot nurses.

`GET E/medication-administrations` returns the history, newest first, including entries marked in error. For a stay it includes doses recorded under its sessions. Requires `encounters.read` and `medication_administrations.read`.

Errors (409): `ADMINISTRATION_ALREADY_RECORDED`, `ADMINISTRATION_NOT_DUE`, `ADMINISTRATION_TOO_SOON`, `ADMINISTRATION_LIMIT_REACHED`, `ADMINISTRATION_DOSE_EXCEEDS_ORDER`, `ADMINISTRATION_ALLERGIES_CHANGED`, `PRESCRIPTION_REVISION_CONFLICT`, `ADMISSION_NOT_ACTIVE`.

### B14. Doses due

`GET /medication-administrations/branch/{branch_uid}/doses`
Requires `patients.read`, `prescriptions.read`, `allergies.read` and `medication_administrations.read`.

Filters: `from` and `to` (at most 24 hours apart), `ward_uid`, `admission_uid`, `state`, `kind`, `limit`, `offset`.

Work slots out when asked. Do not store future doses, because a stopped or changed order would leave wrong ones behind.

| State      | Meaning                                   |
| ---------- | ----------------------------------------- |
| `upcoming` | More than 60 minutes away                 |
| `due`      | Within 60 minutes either side of the slot |
| `overdue`  | More than 60 minutes past with no record  |
| `recorded` | Has a record                              |

`overdue` is only a calculated state. The system never writes `missed` by itself. A person records it with a reason.

Each item returns the patient, ward and bed, drug, ordered dose and route, `scheduled_for`, state, the record if there is one, an allergy summary, `allergies_changed_since_order` and `allowed_actions`. Order by overdue, due, upcoming, then slot time, ward and bed.

`kind=as_needed` lists active as-needed orders, with the last dose time and when the next is allowed.

`GET /medication-administrations/branch/{branch_uid}/summary` returns `due`, `overdue` and `as_of` for the dashboard. It takes `ward_uid` and uses the same permissions.

Include overdue doses from before `from`, back to admission, so a dose is never lost when a shift ends.

### B15. Correct an entry

`POST E/medication-administrations/{administration_uid}/correct` with `{expected_revision, reason, replacement}`.

- Marks the original `entered_in_error` and keeps it visible.
- `replacement` is optional and uses the B13 body. Both changes save together.
- With no replacement, the dose becomes due or overdue again.
- Requires `medication_administrations.correct`, and `.record` when there is a replacement.
- No edit or delete endpoint.

---

## FHIR R5 alignment

Checked 25 December 2026 against search extracts of the published R5 pages, because the pages could not be opened in full. The extracts confirm the status codes, `statusReason`, `isSubPotent`, `groupIdentifier` and `Timing.repeat`. They do not cover `occurence[x]`, `recorded`, as-needed dosing or partial birth dates. Read those definitions before writing migrations.

| Cariva                          | FHIR R5                                                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| Administration `given`          | [MedicationAdministration](https://hl7.org/fhir/R5/medicationadministration.html) `completed` |
| `withheld`, `refused`, `missed` | `not-done`, with the reason in `statusReason`                                                 |
| `entered_in_error`              | `entered-in-error`                                                                            |
| Lower dose than ordered         | `isSubPotent`                                                                                 |
| `occurred_at`, `recorded_at`    | `occurence[x]` (spelled this way in R5), `recorded`                                           |
| Prescription `stopped`          | [MedicationRequest](https://hl7.org/fhir/R5/medicationrequest.html) `stopped`                 |
| `group_uid`                     | `groupIdentifier`                                                                             |
| `schedule`                      | [Timing](https://hl7.org/fhir/R5/datatypes.html#Timing) `repeat`. As-needed maps to `Dosage`  |
| Estimated birth date            | Patient `birthDate` as a partial date, sending only what is known                             |

Cariva policy, not FHIR: the 60-minute window, the reason codes, bed rules, the 5-year age match and all permissions. FHIR has one `not-done` status, so keep Cariva's three outcomes in the reason. No FHIR export or conformance is claimed.

## Tests that must pass

- Two nurses recording the same slot at once: one succeeds, the other gets `ADMINISTRATION_ALREADY_RECORDED`.
- Recording a dose while the order is stopped or the patient is discharged.
- Two patients sent to the same bed at once.
- A failed bed assignment leaves the visit open and creates no admission.
- Slots across midnight, across a month end, and in a branch that is not in Lagos time.
- An order without a schedule never appears in the due list.
- Late entry after a stop: accepted for a time before it, rejected for a time after.
- As-needed limits under two requests at once.
- A blocked permission override denies access even when the role has the grant.
- Another tenant's or branch's records return nothing, including in counts.
- An exact and an estimated registration of the same person at once.

## Decisions needed

Defaults are chosen so work can start. Changing one later is small unless marked.

| Question                                                                         | Default here                                                                       |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| What are the pilot's drug round times?                                           | OD 08:00; BD 08:00, 20:00; TDS 08:00, 14:00, 20:00; QDS 06:00, 12:00, 18:00, 22:00 |
| How late is overdue?                                                             | 60 minutes                                                                         |
| Can nurses admit patients?                                                       | No, only assign beds                                                               |
| Can doctors assign beds?                                                         | No, nurses do. Granting doctors `beds.manage` changes this                         |
| Can receptionists fix a misspelled name directly?                                | No, they send a request                                                            |
| Is it acceptable that a pending correction hints the patient is known elsewhere? | Yes, since it never says where                                                     |
| Who approves the drug names and local products?                                  | **Blocks B11.** Needs a named pharmacist                                           |
| Is the first pilot psychiatric or general?                                       | Visit types stay as they are until this is answered                                |
