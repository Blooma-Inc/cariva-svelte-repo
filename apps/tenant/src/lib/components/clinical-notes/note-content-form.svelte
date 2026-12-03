<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { ClinicalNoteSchema, noteContent } from '$lib/validators/clinical-notes';
	let {
		note,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		note: ClinicalNoteDetail | null;
		locked: boolean;
		onSave: (content: ClinicalNoteContent) => Promise<void>;
		onCancel: () => void;
		onDirty: (dirty: boolean) => void;
	} = $props();
	const initial = untrack(() => ({ title: note?.title ?? '', body: note?.body ?? '' }));
	const form = superForm(
		{ ...initial },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(ClinicalNoteSchema),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked) await onSave(noteContent(next.data));
			}
		}
	);
	const { form: data, enhance } = form;
	$effect(() => onDirty($data.title !== initial.title || $data.body !== initial.body));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<fieldset
		disabled={locked}
		class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
	>
		<FormField {form} name="title"
			><InputField label="Title (optional)" maxlength={200} bind:value={$data.title} /></FormField
		>
		<FormField {form} name="body"
			><TextareaField
				label="Clinical note"
				rows={12}
				maxlength={100000}
				bind:value={$data.body}
			/></FormField
		>
		<p class="text-xs text-muted-foreground">
			Save a draft to continue later. Finalization is a separate step.
		</p>
	</fieldset>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}>Cancel</Button>
		<Button type="submit" disabled={locked}>Save draft</Button>
	</div>
</form>
