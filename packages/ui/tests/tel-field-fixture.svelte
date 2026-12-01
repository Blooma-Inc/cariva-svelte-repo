<script lang="ts">
  import { superForm } from 'sveltekit-superforms';
  import { FormField } from '../src/lib/components/ui/form/index.js';
  import {
    TelField,
    type TelFieldProps
  } from '../src/lib/components/form-inputs/tel-field/index.js';
  let { value = $bindable(''), ...props }: Partial<TelFieldProps> = $props();
  let valid = $state(false);
  const form = superForm({ phone: '' }, { SPA: true, validators: false });
</script>

<FormField {form} name="phone"
  ><TelField label="Phone number" defaultCountry="NG" bind:value bind:valid {...props} /></FormField
>
<output aria-label="Bound phone">{value}</output>
<output aria-label="Phone validity">{String(valid)}</output>
