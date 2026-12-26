<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { z } from 'zod';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { medicationName, prescriptionActions } from '$lib/utils/prescriptions';
	import { PrescriptionReasonSchema } from '$lib/validators/prescriptions';
	let {
		item,
		mode,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		item: PrescriptionItem;
		mode: PrescriptionAction;
		locked: boolean;
		onSave: (reason: string, confirmed: boolean) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const action = $derived(prescriptionActions[mode]);
	const form = superForm(
		{ reason: '', confirmed: false },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(PrescriptionReasonSchema.extend({ confirmed: z.boolean() })),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked && (!action.confirm || next.data.confirmed))
					await onSave(next.data.reason, next.data.confirmed);
			}
		}
	);
	const { form: data, enhance } = form;
	$effect(() => onDirty(!!$data.reason || $data.confirmed));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<h3 class="font-semibold break-words">{medicationName(item.medication)}</h3>
		<p class="text-sm">Use this when: {action.when}</p>
		<p class="text-sm text-muted-foreground">
			{action.detail} The original order is kept, with your reason, your name and the time.
		</p>
		<fieldset disabled={locked} class="space-y-4">
			<FormField {form} name="reason"
				><TextareaField
					label={action.reason}
					rows={4}
					maxlength={1000}
					bind:value={$data.reason}
				/></FormField
			>
			{#if action.confirm}<FormField {form} name="confirmed"
					><CheckField label={action.confirm} bind:checked={$data.confirmed} /></FormField
				>{/if}
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}>Back</Button
		><Button
			type="submit"
			variant="destructive"
			disabled={locked || (!!action.confirm && !$data.confirmed)}>{action.label}</Button
		>
	</div>
</form>
