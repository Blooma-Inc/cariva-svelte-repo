<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { z } from 'zod';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { medicationName } from '$lib/utils/prescriptions';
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
		mode: 'cancel' | 'entered_in_error';
		locked: boolean;
		onSave: (reason: string, confirmed: boolean) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const form = superForm(
		{ reason: '', confirmed: false },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(PrescriptionReasonSchema.extend({ confirmed: z.boolean() })),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked && (mode !== 'cancel' || next.data.confirmed))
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
		<p class="text-sm text-muted-foreground">
			{mode === 'cancel'
				? 'Withdraw this order only if no administrations have occurred. If administration has started or is unknown, this action is unavailable. Cancellation does not record that the patient stopped treatment.'
				: 'Use this when the original order was recorded incorrectly. This marks the entry invalid; it does not record treatment cessation.'}
			The original order, reason, actor and time will be retained.
		</p>
		<fieldset disabled={locked} class="space-y-4">
			<FormField {form} name="reason"
				><TextareaField
					label={mode === 'cancel' ? 'Reason for cancellation' : 'Reason for correction'}
					rows={4}
					maxlength={1000}
					bind:value={$data.reason}
				/></FormField
			>
			{#if mode === 'cancel'}<FormField {form} name="confirmed"
					><CheckField
						label="I confirm that no administrations of this prescription have occurred."
						bind:checked={$data.confirmed}
					/></FormField
				>{/if}
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}>Back</Button
		><Button
			type="submit"
			variant="destructive"
			disabled={locked || (mode === 'cancel' && !$data.confirmed)}
			>{mode === 'cancel' ? 'Cancel prescription' : 'Mark entered in error'}</Button
		>
	</div>
</form>
