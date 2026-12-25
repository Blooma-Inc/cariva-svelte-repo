# SearchableSelectField

A single-choice field with an internal search panel. Use it inside `FormField`, like `SelectField`.

```svelte
<FormField {form} name="practitioner">
  <SearchableSelectField label="Practitioner" {options} bind:value={$formData.practitioner} />
</FormField>
```

Import from `@cariva/ui/components/form-inputs/searchable-select-field/index.js`. Options have `value`, `label`, and optional `description` and `disabled`. Use `description` for a short second line, such as why an option is disabled. Local mode searches labels case-insensitively. Selection closes the panel and restores focus to the trigger.

For backend results, set `filterMode="remote"`. Supply `search`/`onSearchChange`, `isLoading`, `isSearching`, `isLoadingMore`, `error`/`onRetry`, and `hasMore`/`onLoadMore` as needed. Append fetched pages to `options`; reset accumulated pages when the search changes. Keep fetching, debounce, cancellation, permissions, validation, and persistence in the app. Avoid appending responses belonging to an older search.

`onValueChange` returns the selected string; `onSelectionChange` returns the option. The field remembers its selected label when options change. Supply `selectedOption` when an existing value's label is not in the initial options, or when the app needs to persist that selection separately. Clearing `value` clears the displayed selection. Searching does not change the committed value.

Supports `disabled`, `required` (ARIA), `name` (hidden form value), `description`, `floatingLabel`, controlled/bindable `open`, and translated `labels`. Validation remains the consumer's responsibility. Uses the shared Popover and Command primitives for collision handling, focus management, and keyboard navigation; portal content retains the field's theme.
