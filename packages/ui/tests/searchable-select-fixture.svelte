<script lang="ts">
  import { superForm } from 'sveltekit-superforms';
  import { FormField } from '../src/lib/components/ui/form/index.js';
  import {
    SearchableSelectField,
    type SearchableSelectFieldProps
  } from '../src/lib/components/form-inputs/searchable-select-field/index.js';
  let {
    options = [
      { value: 'a', label: 'Ada' },
      { value: 'disabled', label: 'Unavailable', disabled: true },
      { value: 'b', label: 'Bola' }
    ],
    ...props
  }: Partial<SearchableSelectFieldProps> = $props();
  const form = superForm({ practitioner: '' }, { SPA: true, validators: false });
  const { form: data } = form;
</script>

<div class="dark" style="--primary: rgb(30, 120, 100); font-family: monospace;">
  <FormField {form} name="practitioner"
    ><SearchableSelectField
      label="Practitioner"
      bind:value={$data.practitioner}
      {options}
      {...props}
    /></FormField
  >
</div>
