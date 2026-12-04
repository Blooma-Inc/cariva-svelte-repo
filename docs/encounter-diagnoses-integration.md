# Encounter diagnoses integration

Updated 3 December 2026. Implemented against `.docs/openapi.json`.

## Delivered workflow

- Encounter Diagnoses tab with paginated reads, local skeletons, empty and error states.
- Searchable, paginated ICD-11 MMS catalog retaining the selected release.
- Record, edit and mark entered in error while the encounter is in progress.
- Explicit diagnostic certainty and clinical status; visit priority remains separate.
- Explicit confirmation before replacing an existing primary diagnosis. Both condition and relationship revisions are sent for each affected diagnosis.
- Entered-in-error records remain visible with the correction reason and time. Correcting the primary does not select a replacement automatically.
- Completed encounters retain readable diagnoses without mutation actions. Closing an encounter does not resolve its conditions.
- Editors return to the encounter’s Diagnoses tab. Headers and footers remain fixed, with padded scrolling bodies and guarded unsaved drafts.

## Backend contract used

| Operation                | Endpoint                                                        | Permission requirements               |
| ------------------------ | --------------------------------------------------------------- | ------------------------------------- |
| Search codes             | `GET /diagnosis-codes`                                          | `diagnoses.read`                      |
| List encounter diagnoses | `GET /encounters/branch/{branch_uid}/{encounter_uid}/diagnoses` | `encounters.read`, `diagnoses.read`   |
| Record diagnosis         | `POST` to the collection above                                  | `encounters.read`, `diagnoses.create` |
| Edit diagnosis           | `PATCH` to the collection’s `/{diagnosis_uid}`                  | `encounters.read`, `diagnoses.update` |
| Correct erroneous entry  | `POST` to `/{diagnosis_uid}/entered-in-error`                   | `encounters.read`, `diagnoses.update` |

Paths are relative to `/api/v1`. The recording UI also requires catalog read access.

Creation sends a UUID idempotency key. An unconfirmed creation retains the exact payload and key for retry. Unconfirmed edits and corrections require a fresh review instead of automatic replay. Conflict, permission and stale revision errors are surfaced to the practitioner; they do not appear as empty data.

Updates omit unchanged fields. Only `supporting_notes` is sent as explicit `null`; this follows the documented rule despite the broader nullable schema. Code identifier and release change together.

Reads and mutations validate tenant, branch, patient, patient link and encounter context. Cached query keys include viewer/session and record scope. UI actions also respect server-provided `allowed_actions`. Backend authorization remains authoritative.

## Access and scope

Follow [CARIVA-ACCESS-001](patient-data-access-policy.md). Records retain tenant/patient ownership and their source encounter and branch. This slice uses the existing active-branch encounter workspace; it does not introduce a tenant-wide diagnosis history view or widen clinical access. Assignment to a practitioner is not an additional diagnosis authorization rule.

This workflow does not promote diagnoses into an ongoing problem list. DSM, ICD-11 postcoordination, hard deletion and corrections after encounter closure remain outside this slice. Separate clinical status, verification status and encounter priority follow the agreed domain model; this integration does not establish FHIR serialization or conformance.

## Verification

Live local verification used the existing fictional fixture Tosin Akinwale and encounter `ENC/2026/000005`:

- Recorded Generalised anxiety disorder (`6B00`) and Chronic insomnia (`7A00`), release `2026-01`.
- Replaced the primary with explicit confirmation and verified the former primary became secondary.
- Marked the insomnia entry entered in error and verified its retained reason, time and removal of edit actions.
- Updated the anxiety diagnosis to confirmed and primary.
- Completed the encounter and verified both diagnoses remained readable, with all diagnosis mutation actions removed. Anxiety remained clinically active.

Automated coverage checks scope and permission gates, session changes, catalog pagination, cache keys, mutation revisions, primary replacement payloads, correction immutability, idempotent creation retry, uncertain edit recovery and compiled component JavaScript syntax.

No additional blocking backend endpoint is required for this encounter workflow. Cross-branch clinical history and ongoing problem management need their own scoped workflows before implementation.
