<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { admissionBed, admissionPatient } from '$lib/utils/admissions';
	import { bedName } from '$lib/utils/beds';
	import { ReleaseFormSchema } from '$lib/validators/admissions';
	import type AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import BedNotice from './bed-notice.svelte';
	let {
		item,
		refreshing,
		mutation,
		onSave,
		onCancel,
		onDirty
	}: {
		item: AdmissionItem;
		refreshing: boolean;
		mutation: AdmissionEditorStore;
		onSave: (item: AdmissionItem, reason: string) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const form = superForm(
		{ reason: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(ReleaseFormSchema),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !mutation.locked && !refreshing) await onSave(item, next.data.reason);
			}
		}
	);
	const { form: data, enhance } = form;
	const name = $derived(admissionPatient(item));
	$effect(() => onDirty(!!$data.reason));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		{#if mutation.code === 'BED_ASSIGNMENT_CHANGED'}<BedNotice
				title="This patient’s bed changed"
				detail={`Nothing was saved. ${name} is now in ${admissionBed(item)}. Check this, then try again.`}
			/>
		{:else if mutation.error}<BedNotice
				title="The bed was not released"
				detail={mutation.error}
			/>{/if}
		<p>
			Use this only if the bed was assigned by mistake. To move the patient, use Transfer. To end
			the stay, use Discharge.
		</p>
		<fieldset disabled={mutation.locked}>
			<FormField {form} name="reason"
				><TextareaField
					label="Reason for release"
					rows={3}
					maxlength={1000}
					bind:value={$data.reason}
				/></FormField
			>
		</fieldset>
		<p class="text-muted-foreground">
			{name} will show as waiting for a bed. {bedName(item.current_bed?.bed_label ?? 'The bed')} is available
			again.
		</p>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		><Button
			type="submit"
			size="lg"
			variant="destructive"
			isLoading={mutation.busy}
			disabled={mutation.locked || refreshing || !$data.reason.trim()}>Release bed</Button
		>
	</div>
</form>
