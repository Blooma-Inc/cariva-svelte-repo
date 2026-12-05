<script lang="ts">
  import { superForm } from 'sveltekit-superforms';
  import { FormField, FieldErrors } from '../src/lib/components/ui/form/index.js';
  const form = superForm({ body: '' }, { SPA: true, validators: false });
  form.errors.set({ body: ['Enter the clinical note.', 'Enter the clinical note.'] });
</script>

<FormField {form} name="body"><FieldErrors /></FormField>
