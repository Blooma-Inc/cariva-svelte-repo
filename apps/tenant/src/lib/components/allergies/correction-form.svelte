<script lang="ts">
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	let {
		item,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		item: AllergyItem;
		locked: boolean;
		onSave: (reason: string) => Promise<void>;
		onCancel: () => void;
		onDirty: (dirty: boolean) => void;
	} = $props();
	const form = superForm(
		{ reason: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(
				z.object({ reason: z.string().trim().min(1, 'Explain the correction.').max(1000) })
			),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked) await onSave(next.data.reason);
			}
		}
	);
	const { form: data, enhance } = form;
	$effect(() => onDirty(Boolean($data.reason)));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<h3 class="font-semibold break-words">{item.substance}</h3>
		<p class="text-sm">
			Use this for a mistakenly recorded entry. The entry and its history remain readable. This is
			not a clinical resolution or a no-known-allergies assessment.
		</p>
		<fieldset disabled={locked}>
			<FormField {form} name="reason"
				><TextareaField
					label="Reason for correction"
					maxlength={1000}
					rows={4}
					bind:value={$data.reason}
				/></FormField
			>
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" onclick={onCancel}>Cancel</Button><Button
			type="submit"
			variant="destructive"
			disabled={locked}>Mark entered in error</Button
		>
	</div>
</form>
