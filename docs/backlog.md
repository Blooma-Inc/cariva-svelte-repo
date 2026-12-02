# Feature backlog

## Prioritization

Prioritize features whose absence blocks or materially disrupts daily healthcare operations. Assess work against the patient journey: registration, booking, arrival and check-in, clinical encounters, treatment and orders, admissions, and discharge. Defer supplementary views and enhancements until operational blockers are addressed. Confirm existing capabilities and gaps before proposing the next implementation.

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
