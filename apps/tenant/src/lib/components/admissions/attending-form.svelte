<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { admissionAttending } from '$lib/utils/admissions';
	import { attendingFormSchema } from '$lib/validators/admissions';
	import type AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import AttendingField from './attending-field.svelte';
	let {
		scope,
		item,
		mutation,
		onSave,
		onCancel,
		onDirty
	}: {
		scope: AdmissionScope;
		item: AdmissionItem;
		mutation: AdmissionEditorStore;
		onSave: (attending: string) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const form = superForm(
		{ attending: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(untrack(() => attendingFormSchema(item.attending_uid))),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !mutation.locked) await onSave(next.data.attending);
			}
		}
	);
	const { form: data, enhance } = form;
	$effect(() => onDirty(!!$data.attending));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<div class="space-y-1 rounded-xl border bg-primary/5 p-4">
			<p class="text-muted-foreground">Attending doctor now</p>
			<p class="font-semibold">{admissionAttending(item)}</p>
		</div>
		{#if mutation.error}<p
				role="alert"
				class="rounded-xl border border-destructive p-4 break-words"
			>
				{mutation.error}
			</p>{/if}
		<fieldset disabled={mutation.locked}>
			<FormField {form} name="attending"
				><AttendingField
					{scope}
					label="New attending doctor"
					disabled={mutation.locked}
					bind:value={$data.attending}
				/></FormField
			>
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		><Button type="submit" size="lg" disabled={mutation.locked} isLoading={mutation.busy}
			>Change doctor</Button
		>
	</div>
</form>
