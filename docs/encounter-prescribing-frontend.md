# Encounter prescribing frontend

Implemented locally: 7 December 2026. Changes remain uncommitted; this document is not deployment or clinical sign-off.

## Entry point and scope

Open an encounter, then **Prescriptions**, using an account with `encounters.read` and `prescriptions.read` in the authorized operational branch. Creation additionally requires `patients.read`, `allergies.read`, `prescriptions.create` and current server eligibility. Effective permissions and server actions gate cancellation/correction separately. There is no role-name or primary-practitioner shortcut.

The tab lists original orders, including terminal entries, with pagination. View details to cancel an unadministered order or mark a mistaken active order entered in error. Both actions collect reasons; cancellation additionally requires explicit clinician confirmation that no administrations occurred. These actions follow the published post-closure policy. No ordinary edit, delete, stop/discontinue or actual-use workflow is added.

The prescribing sheet selects an exact catalogue product and uses its permitted dose units. Oral products and course units follow the current API options. No regimen is inferred from product strength. A review step precedes saving. Additional notes are optional and remain separate from patient instructions and the regimen.

The editor reuses the paginated patient allergy view with reaction/history access. The displayed context and full collection must load successfully with a matching revision before acknowledgement. Failed reads, filtered views and expired context cannot authorize submission. The signed token is refreshed explicitly; acknowledgement resets when context or read readiness changes. Acknowledgement is not an allergy review or a safety clearance.

Typed TanStack observers use scoped fetch-key factories and session/access checks. Mutation receipts are validated against the selected encounter and submitted order. Uncertain create/cancel/correction attempts retain their exact payload and idempotency key; 409 conflicts require renewed review. Cache invalidation refreshes prescriptions, catalogue and allergy data as applicable. Session/access changes discard drafts and late responses. Closing a draft or unconfirmed request requires confirmation.

## Verification

34 new prescribing tests passed. A combined run of prescribing, allergy and diagnosis coverage passed 86 tests (the new component checks were subsequently strengthened and all 34 prescribing tests passed again). Tenant type checking passed with zero errors/warnings; changed-file ESLint and the production build passed. Browser cases remain unexecuted for the host restriction below.

- Focused automated coverage includes permission denial, late/foreign receipts, cache scope, unloaded catalogue, dose validation, notes normalization, allergy acknowledgement, cancellation confirmation, terminal actions, exact retries and concurrency.
- Component compiler tests also parse the generated JavaScript, covering a Svelte optional-parameter emission issue found during production bundling.
- Browser regression cases cover leaving the loading state, unloaded catalogue and full allergy-read failures. They could not execute on this host because Chromium terminated at launch with a macOS MachPort permission error.
- No database fixtures were created for this feature. Live backend authorization, seeded grants, catalogue readiness, clinical review and end-to-end mutation/race behavior remain to be verified against a running deployment.

## Next integration QA

Use a realistic fictional patient and a newly opened encounter with an eligible medical officer. Confirm catalogue loading before creating an order. Verify product identity/strength display, compatible units, full allergy pagination, patient instructions and optional notes, the review step, authoritative receipt and reload persistence. Exercise changed/expired allergies, catalogue retirement and uncertain requests without creating duplicates. Verify reasoned cancellation and entered-in-error after encounter closure; unauthorized roles must not access clinical requests. Complete the synthetic encounter after testing. Preserve existing patient records and account grants.

FHIR mappings remain design references in [the backend handoff](encounter-prescribing-backend-handoff.md). This frontend does not expose a FHIR endpoint or establish FHIR conformance, automated interaction checks, dispensing or medication administration.
