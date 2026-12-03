# Project Ground Rules

These rules apply to all work in this repository.

1. Do not add code comments.
2. Make changes in small, focused, independently reviewable chunks. Large changes or diffs are not allowed.
3. Follow the project's existing architecture patterns and code style. Read the relevant surrounding code before making changes.
4. Before implementing any feature, present a plan describing the approach, scope, and small implementation chunks. Plan before executing.
5. Leave changes uncommitted for user review. Commit only after the user approves the reviewed changes.

## Patient data and access baseline

- Follow [CARIVA-ACCESS-001](docs/patient-data-access-policy.md) for patient ownership, clinical history, branch operations and staff eligibility. Treat it as the accepted baseline; document concrete gaps and proposed revisions instead of re-deciding it per feature.
- Patient-related records belong to the tenant and patient, retaining source branch/encounter. Clinical reads require their specific permissions and restrictions; tenant administration alone does not grant clinical access. Branch operations and selected staff remain subject to the operation's branch scope and eligibility.
- Distinguish agreed policy from current API delivery. Do not silently broaden existing authorization or grant administrative permissions to enable clinical history. Update the baseline and affected handoffs when an approved revision changes it.

## Frontend design and loading conventions

- Use `packages/ui` as the design system and the relevant Figma design for feature layouts when one exists. Reuse comparable existing screens when no design exists.
- Use skeleton loaders that match the actual content being fetched: preserve its layout, component sizes, field groups, cards, and table columns. Load independent sections separately and keep their skeletons local to those sections.
- Gate data requests, navigation, visible actions, and mutation submissions by the applicable permissions.
- Use `EmptyState` from `@cariva/ui/components/empty-state/index.js` for empty data, no matching results (`kind="no-results"`), and request failures (`kind="error"`). Use the compact layout inside small cards and form sections, and the full layout for workspaces and tables. Offer permission-gated creation actions for empty data, secondary clear-filter actions for no results, and secondary retry actions for failed requests.

- Use `DialogTitle` for dialog titles and `SheetTitle` for sheet titles, inside their corresponding header components. Shared title typography in `packages/ui` is 20px semibold with a 28px line height, foreground colour and left alignment. Use `DialogDescription`/`SheetDescription` for 14px regular muted subtitles with the shared 6px header gap. Do not replace overlay titles with `Heading` or add local size, weight, colour or alignment overrides.

- Form and detail modals use a bounded flex layout: a non-scrolling header with a full-width bottom border, a `min-h-0` scrolling body, and a non-scrolling action footer with a full-width top border. Apply padding to these regions instead of the outer content. Keep submit actions outside the scrolling body, including confirmation steps and nested forms. Match the branch form header’s `p-2` padding and `top-2 right-2` close-button position, reserving space for the close button beside the title. Preserve close guards and check narrow viewports.

- Every `TelField` must occupy its own full-width row within its form section, including on desktop. Apply the full-row span to its enclosing `FormField` or layout container; keep the country selector beside its number input as one field.

- Tenant staff have at most one active role. Use a single-choice role selector; replacing or removing a role must preserve explicit permission overrides and must not display revoked assignment history as current roles.
