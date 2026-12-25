<script lang="ts">
	import { untrack } from 'svelte';
	import Save from '@lucide/svelte/icons/save';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { TelField } from '@cariva/ui/components/form-inputs/tel-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import {
		ProfileRecordSchema,
		profileForm,
		profileFields,
		profileValues,
		type ProfileEditorSection
	} from '$lib/utils/patient-profile-edit';
	let {
		section,
		record,
		busy,
		blocked,
		onSave,
		onBack
	}: {
		section: ProfileEditorSection;
		record?: object | null;
		busy: boolean;
		blocked: boolean;
		onSave: (values: Record<string, string | number | boolean | null>) => Promise<void>;
		onBack: () => void;
	} = $props();
	const initial = untrack(() => profileForm(section, record));
	const fields = $derived(
		profileFields[section].filter((field) => field.key !== 'zip_code' || initial.zip_code)
	);
	const form = superForm(initial, {
		SPA: true,
		dataType: 'json',
		resetForm: false,
		validators: zod4Client(ProfileRecordSchema),
		onUpdate: async ({ form }) => {
			if (form.valid && !busy && !blocked) await onSave(profileValues(form.data));
		}
	});
	const { form: data, enhance } = form;
</script>

<form
	use:enhance
	method="POST"
	class="flex min-h-0 flex-1 flex-col overflow-hidden"
	style="--field-height:3.5rem;--field-padding-y:.625rem"
>
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<fieldset disabled={busy || blocked} class="space-y-4">
			{#if section === 'contact_persons'}
				<FormField {form} name="role"
					><SelectField
						type="single"
						label="Contact type"
						placeholder="Select contact type"
						bind:value={$data.role}
						selectables={[
							{ value: 'emergency_contact', label: 'Emergency contact', enable: true },
							{ value: 'next_of_kin', label: 'Next of kin', enable: true }
						]}
					/></FormField
				>
				<FormField {form} name="priority"
					><SelectField
						type="single"
						label="Priority"
						placeholder="Select priority"
						bind:value={$data.priority}
						selectables={[
							{ value: '1', label: 'Priority 1', enable: true },
							{ value: '2', label: 'Priority 2', enable: true }
						]}
					/></FormField
				>
			{/if}
			{#each fields as field (field.key)}
				<FormField
					{form}
					name={field.key}
					class={field.key === 'primary_phone' || field.key === 'secondary_phone'
						? 'col-span-full'
						: undefined}
				>
					{#if field.key === 'primary_phone' || field.key === 'secondary_phone'}
						<TelField defaultCountry="NG" label={field.label} bind:value={$data[field.key]} />
					{:else}
						<InputField
							label={field.label}
							type={field.key === 'email' ? 'email' : 'text'}
							bind:value={$data[field.key]}
						/>
					{/if}
				</FormField>
			{/each}
			{#if section === 'contacts' || section === 'insurances'}<FormField {form} name="is_primary"
					><CheckField label="Primary record" bind:checked={$data.is_primary} /></FormField
				>{/if}
			{#if section === 'addresses'}<FormField {form} name="is_current"
					><CheckField label="Current address" bind:checked={$data.is_current} /></FormField
				>{/if}
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={busy} onclick={onBack}
			><ArrowLeft class="size-3" aria-hidden="true" />Back</Button
		>
		<Button type="submit" disabled={busy || blocked}
			><Save class="size-3" aria-hidden="true" />{busy ? 'Saving…' : 'Save details'}</Button
		>
	</div>
</form>
