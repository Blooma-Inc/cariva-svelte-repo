<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { DiagnosisReasonSchema } from '$lib/validators/diagnoses';
	let {
		diagnosis,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		diagnosis: DiagnosisItem;
		locked: boolean;
		onSave: (reason: string) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const form = superForm(
		{ reason: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(DiagnosisReasonSchema),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked) await onSave(next.data.reason);
			}
		}
	);
	const { form: data, enhance } = form;
	$effect(() => onDirty(!!$data.reason));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<h3 class="font-semibold break-words">{diagnosis.display}</h3>
		<p class="text-sm text-muted-foreground">
			Use this when the entry was recorded incorrectly. The record and its history will be retained.
			This does not mean the condition has resolved.
		</p>
		{#if diagnosis.priority === 'primary'}<p class="text-sm">
				This entry will no longer be primary. No replacement will be chosen automatically.
			</p>{/if}
		<fieldset disabled={locked}>
			<FormField {form} name="reason"
				><TextareaField
					label="Reason for correction"
					rows={4}
					maxlength={1000}
					bind:value={$data.reason}
				/></FormField
			>
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}>Cancel</Button
		><Button type="submit" variant="destructive" disabled={locked}>Mark entered in error</Button>
	</div>
</form>
