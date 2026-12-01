# Patient registration review and backend clarification request

Reviewed: 29 November 2026

## Purpose and scope

Confirm that receptionists can reliably identify a patient, register or link the correct record, capture necessary details, and continue to booking or an encounter. This is an operational prerequisite to clinical documentation.

This review covers the current tenant frontend and `.docs/openapi.json`. Findings below are from static code and contract inspection; no real patient records were created or linked, and backend implementation behavior has not been independently verified. This document requests clarification, not approval to change the backend or its authorization model.

Consent records and the consolidated patient activity timeline remain deferred.

## Current frontend flow

1. Staff open `/patients`, which is configured to require `patients.read`. The page shows the tenant patient list and, with `patient.register`, a New Patient card.
2. The visible registration form captures first name, last name, other name, gender, date of birth, and optional NIN. Although its payload schema supports other sections, this screen always initializes contact, address, personal details, next of kin, emergency contacts, and insurance to null and provides no controls for them.
3. A valid submission calls `POST /patients/check-existing` with the biographical details. The documented permission is `patient.registry_search`.
4. If the response has `exists: false`, the frontend calls `POST /patients/register`. It passes all returned candidate UIDs as `dismissed_candidate_uids` and sets `was_ambiguous_check` from the confidence value. There is no explicit review of those dismissed candidates on this path.
5. If `exists: true`, the frontend displays the returned candidates. It treats any truthy `patient_tenant_links` value as an existing link and displays See Profile. Otherwise, it displays Register, which calls `POST /patients/{patient_uid}/link-to-tenant`.
6. Registration or linking success shows a toast and invalidates the tenant patient list. The registration store discards response data. Registration resets the form; linking resets the form and candidate list. There is no direct transition to the resulting patient profile, booking, or encounter.

The separate Registry Search component is not mounted on the active patient page. `register/no-page.svelte` is not a SvelteKit `+page.svelte`, so it does not create a dedicated registration route despite the route configuration entry.

## Confirmed frontend gaps

| Priority | Finding                                                                                                                                                                                                                                                            | Operational consequence                                                                                                                                                                | Source                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| High     | See Profile on duplicate candidates has no click handler or link.                                                                                                                                                                                                  | Staff cannot open a matched patient through this action.                                                                                                                               | `apps/tenant/src/routes/(protected)/patients/register/components/new-patient-form.svelte`                        |
| High     | Existing-link detection uses truthiness rather than checking a link for the current tenant. An empty array is truthy.                                                                                                                                              | A candidate with `[]` is classified as linked; a link for another tenant would also be misclassified if the API returns it. Actual response scope needs confirmation.                  | Same registration component; `PatientSearchResultItem` in the API docs                                           |
| High     | Duplicate decisions use only `exists`; candidates on the false path are passed as dismissed without a separate staff decision. The true path has no dismiss-and-create action.                                                                                     | Staff may bypass candidate review or be unable to register a distinct person with similar details, depending on backend confidence semantics.                                          | Same registration component                                                                                      |
| High     | Registration visibility checks `patient.register`, but its mandatory first request needs `patient.registry_search`. PatientStore does not recheck permissions or session scope before mutation or after asynchronous results.                                      | A register-only user reaches a form that cannot complete; a changed session can leave an in-flight multi-step flow using stale context. Backend enforcement must remain authoritative. | Patient page, registration component, `apps/tenant/src/lib/store/patient/index.svelte.ts`                        |
| High     | Patient-list search has no bound value or request update; the filter button has no action.                                                                                                                                                                         | Returning-patient lookup through the visible controls does not work.                                                                                                                   | `apps/tenant/src/routes/(protected)/patients/components/recent-registration.svelte`                              |
| High     | Tenant-list query keys contain neither tenant/actor nor filter/pagination parameters. Parameter changes do not produce distinct query identities, and the screen has no explicit refetch on page changes.                                                          | Cache reuse and pagination need correction and verification before staff rely on the list. This is a frontend isolation risk, not proof of backend data exposure.                      | `apps/tenant/src/lib/hooks/patients/fetch-key-factory.ts`, `use-fetch-tenant-patients.ts`, global query provider |
| High     | No visible controls collect contact, next-of-kin, emergency-contact, address, or insurance details; the current patient API docs expose no demographic update endpoint.                                                                                            | Those details cannot be captured through this registration screen or completed later through a documented update flow.                                                                 | Registration component, validation schema, patient API paths                                                     |
| Medium   | Other Name is marked required in the UI, while the backend makes it optional/nullable. Names use trimmed strings without non-empty constraints; gender is not enum-constrained in the frontend schema. DOB has a UI maximum but no schema-level future-date check. | Inconsistent validation and avoidable registration failures. Backend rules need alignment; the UI maximum alone is not schema validation.                                              | `register/validation.ts`, registration component, `PatientBioPayload`                                            |
| Medium   | Success returns no patient identity to the caller. The registration request is typed as an existence-check response, while the API documents boolean data.                                                                                                         | Staff receive a toast and reset instead of a reliable link to the resulting patient.                                                                                                   | `apps/tenant/src/lib/requests/patient.ts`, PatientStore, API responses                                           |

## Existing documented API surface

Paths below are relative to `/api/v1`.

| Endpoint                                      | Documented permission     | Documented result                                                                             |
| --------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------- |
| `GET /patients`                               | `patients.read`           | Paginated patients linked to the current tenant; supports `q` and identity filters.           |
| `GET /patients/registry-search`               | `patient.registry_search` | Candidate patient identities and nullable tenant-link arrays.                                 |
| `POST /patients/check-existing`               | `patient.registry_search` | `exists`, optional confidence (`confirmed`, `possible`, `ambiguous`), and candidates.         |
| `POST /patients/register`                     | `patient.register`        | Boolean data; accepts bio plus optional supplemental sections and candidate-dismissal fields. |
| `POST /patients/{patient_uid}/link-to-tenant` | `patient.register`        | Boolean data.                                                                                 |
| `GET /patients/{patient_uid}`                 | `patients.read`           | Linked patient profile including supplemental details.                                        |

`PatientTenantLinkItem` contains tenant UID, patient UID, patient number, optional imported patient number, and source. It has no branch UID. This establishes the documented data shape, but does not by itself establish the intended branch visibility policy.

## Request to the backend team

Please provide the implemented end-to-end registration flow, including transaction boundaries, permission checks, identity scope, response examples, and known incomplete behavior. Please distinguish current implementation from proposed behavior. An explanatory document and accurate OpenAPI examples are sufficient to start; frontend changes should follow the agreed contract.

### 1. Identity, tenant links, and branch access

- Is patient identity shared across tenants, while patient numbers are tenant-specific? Which demographic/contact fields are global versus tenant-owned?
- Does registration create only an identity and tenant link, or also a branch association or other operational records? What determines the first registering branch?
- Can a branch receptionist search, view, and book any patient linked to their tenant, including someone first registered at another branch? If not, what enforces and represents branch visibility?
- Does `patient_tenant_links` contain only the current tenant's link, all links, an empty array, or null? Please provide examples for each relevant state.
- What information may a registry search expose before a patient is linked? What confirmation or verification is required before linking a global identity into this tenant?
- Who may correct shared identity/contact data after linking, and what happens to other tenants using the same identity?

### 2. Duplicate matching and staff decisions

Please supply an outcome table for supported combinations of `exists`, `confidence`, candidates, and current-tenant link status, with the permitted next frontend action.

Cover at least:

- No match: create a new identity and tenant link.
- Confirmed match already linked to this tenant: open the existing tenant patient.
- Confirmed match not linked here: verify identity and link, following the implemented policy.
- Possible or ambiguous matches: explain whether staff must review, may dismiss, or must escalate.
- Distinct people with identical names, DOB, and gender; missing NIN; conflicting or mistyped NIN.
- `exists: true` with no candidates, if this can occur.

Clarify exactly what `dismissed_candidate_uids` and `was_ambiguous_check` mean, who can supply them, and whether the server reruns matching rather than trusting these client claims. Does registration independently prevent duplicates if the preceding check is skipped, outdated, or manipulated? Are dismissals recorded with the staff actor and reason?

### 3. Minimum registration and later completion

- Which fields are required to create a bookable patient today? Which can be completed later?
- How should unknown DOB, estimated age, unidentified walk-ins, patients without NIN, minors, and patients unable to provide contact details be handled? Explicitly identify unsupported cases; the frontend should not invent identity data.
- What are the normalization and validation rules for names, gender, DOB, NIN, phone numbers, and email? Explain empty string versus null versus omission.
- Which endpoint updates or adds contact details, addresses, personal information, next of kin, emergency contacts, and insurance after registration? No such patient update route is exposed in the current docs.
- How are multiple contacts/addresses, primary flags, contact roles, and priorities managed? Are insurance details simply recorded or separately verified?
- Can a patient be booked or an encounter started immediately after identity-only registration, or is there a server-enforced completeness requirement?

### 4. Contract inconsistencies to resolve

- `PatientEmergencyContactPayload.priority` currently documents `minimum: 2` and `maximum: 1`. No explicitly supplied integer can satisfy both. Please confirm intended values, default behavior, and runtime validation, then correct the contract.
- Contact `email`, `primary_phone`, and `secondary_phone` are required keys but nullable. Emergency contacts require `secondary_phone`; address fields including zip code are required strings. Confirm which details are actually mandatory and whether unavailable values should be omitted, null, or blank.
- Confirm Other Name is optional, and document non-empty requirements and future-DOB rejection.
- Registration and linking currently document boolean data. Can success return the resulting `patient_uid`, tenant-link UID, and patient number, with a clear created/already-linked outcome? Please agree on a compatible change before updating consumers.
- Can imported patient numbers be supplied during normal registration or only through a separate migration workflow? They appear in frontend initial form data but are not in `PatientBioPayload`.

### 5. Permissions, concurrency, and failures

- Confirm the permission bundle for a receptionist completing the entire workflow: list/read, duplicate check/registry search, create or link, later edit, and booking. How should users with only a subset behave?
- Confirm authorization rechecks and tenant/branch scoping for each endpoint, including linking an arbitrary patient UID.
- Are patient creation, nested details, tenant linking, and patient-number allocation atomic? Does a failure roll everything back?
- What happens when two receptionists register the same patient concurrently, or the network times out after the server commits? Is retry/linking idempotent, and how does the client recover the canonical patient?
- Please document error codes and structured responses for duplicates discovered during creation, already-linked patients, invalid identity data, denied access, stale decisions, and partial/failed writes.
- Clarify whether registration or linking creates an appointment, encounter, admission, or queue entry automatically, or whether each is a separate explicit operation.

## Operational scenarios to verify together

1. New patient with minimum supported details; registration returns an identity that can be opened and booked.
2. Returning tenant patient found through search; staff open the existing record without creating another.
3. Registry patient not yet linked to this tenant; authorized staff complete the approved verification/linking flow.
4. Possible duplicates are reviewed explicitly; genuinely distinct people can be registered using the agreed process.
5. No middle name, no NIN, and unavailable optional contact information behave consistently with the contract.
6. Supplemental information can be saved at registration or completed later without creating a second identity.
7. Two simultaneous registrations, retry after timeout, and repeated linking resolve safely to the intended record.
8. Missing/revoked permissions, session changes, and branch changes do not display stale patient results or submit a flow under stale context.
9. Tenant list search and pagination return the correct scoped records; another actor or tenant does not reuse prior cached results.
10. Failed registration preserves entered information and provides a clear recovery path.

## Recommended next work

First agree on the duplicate-decision matrix, identity/link scope, minimum data and completion flow, success response, and retry behavior. Then make focused frontend changes: repair returning-patient lookup and profile actions; harden scope and permission checks; align validation and duplicate review; implement the agreed registration/completion form and post-success continuation. Verify these operational scenarios before starting vitals and clinical documentation.
