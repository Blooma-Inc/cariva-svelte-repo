# Feature backlog

## Prioritization

Prioritize features whose absence blocks or materially disrupts daily healthcare operations. Assess work against the patient journey: registration, booking, arrival and check-in, clinical encounters, treatment and orders, admissions, and discharge. Defer supplementary views and enhancements until operational blockers are addressed. Confirm existing capabilities and gaps before proposing the next implementation.

## Walk-in queue

- Status: Deferred by product decision on 25 December 2026, in favour of admissions, ward prescribing and medication administration.
- Scope: Today's outpatients in order of arrival, with or without an appointment, from waiting through vitals to being seen by a doctor.
- Current behavior: Arrival and check-in exist only for booked appointments. A walk-in's visit can be started, but no screen shows who is waiting.
- Dependencies: Backend queue contract, and default permission for doctors and nurses to start visits (B1 in the [inpatient medication backend handoff](inpatient-medication-backend-handoff.md)).
- Revisit before the pilot launch, which includes outpatients.

## Doses given in a visit

Deferred by product decision on 29 December 2026. The backend stays as it is for now, and the app covers what it can without it.

### Doses from a visit closed before admission are missing from the stay

- Priority: High. A nurse may repeat a dose that was already given.
- Current behavior: The stay's chart shows doses from the visit only when the patient was admitted while that visit was still open. If the visit was closed first, the stay has no link to it. The doses stay on the visit, and the stay's chart does not say that anything is missing.
- Cause: The backend links only an open visit to an admission. The app also tells staff who cannot close visits to close the visit first, or ask a doctor to admit the patient.
- Proposed fix: The backend chart query also returns doses from the same patient's visits in the branch that ended shortly before admission. The app needs no change for this.
- Before implementation: The clinical lead confirms the time limit, for example 24 hours.
- Revisit before the pilot launch.

### Dose limits do not carry over from the visit to the ward

- Current behavior: The shortest gap and the daily maximum are counted for each order. A dose from the visit does not count towards a new ward order. The stay's chart says so beside those doses.
- Before implementation: The clinical lead decides if the limits should cover the same drug across orders.

### No late entry after a visit ends

- Current behavior: The server accepts a dose from before the visit ended, for 24 hours. The app stops showing Give when the visit ends, so staff cannot use this. If the visit ends while the form is open, an earlier time can still be entered.
- Scope: Offer a late entry for the first 24 hours after the visit ends.

### Old doses cannot be replaced

- Current behavior: More than 24 hours after a visit ends, a wrong dose can be marked as entered in error, but the right dose cannot be recorded in its place. The app explains this when it happens.
- Before implementation: The clinical lead decides if a replacement should be allowed later than that.

### No list of doses still to give in visits

- Current behavior: These doses never appear on the medication round. Staff must open each visit to see them.
- Before implementation: The clinical lead confirms if outpatient and emergency nurses need a list.

## Patient consent records

- Status: Deferred by product decision on 29 November 2026.
- Scope: View and manage consent records within the patient profile.
- Before implementation: Agree on consent types, statuses, recording and withdrawal actions, history, permissions, and tenant/branch scope with the backend.
- Dependencies: Backend API contract and endpoints, followed by frontend integration.
- Current behavior: The Consents tab indicates that records are unavailable. Do not infer consent from missing data.
- Resume only when explicitly reprioritized.

## Patient activity timeline

- Status: Deferred by product decision on 29 November 2026.
- Scope: A consolidated patient activity history within the patient profile.
- Dependencies: Backend event feed, event definitions, pagination, and permission-aware tenant/branch scope.
- Current behavior: The Timeline tab shows only available registration and last-updated timestamps, with an explicit limitation notice.
- Resume only when explicitly reprioritized. This deferral concerns the patient-facing activity view; existing audit logging remains in place.

## NIN verification

- Status: Deferred by product decision on 1 December 2026.
- Scope: External verification of the patient's NIN identifier.
- Existing identity capture and correction flows do not establish external verification.
- Resume only when explicitly reprioritized; not a prerequisite for encounter vitals.

## Global file uploads

- Status: Deferred by product decision on 1 December 2026.
- Scope: General file upload and attachment workflows across the application.
- Resume only when explicitly reprioritized; not a prerequisite for encounter vitals.
