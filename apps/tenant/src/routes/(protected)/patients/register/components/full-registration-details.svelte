<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { TelField } from '@cariva/ui/components/form-inputs/tel-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import {
		PersonalContactSchema,
		ContactPersonsSchema,
		InsuranceDetailsSchema,
		registrationSupplements,
		type FullRegistrationDraft,
		type RegistrationSupplements
	} from '$lib/utils/patient-supplements';
	let {
		draft = $bindable(),
		busy,
		blocked = false,
		onSave,
		onBack
	}: {
		draft: FullRegistrationDraft;
		busy: boolean;
		blocked?: boolean;
		onSave: (value: RegistrationSupplements) => Promise<void>;
		onBack: () => void;
	} = $props();
	const initial = untrack(() => $state.snapshot(draft));
	let step = $state(0);
	let error = $state('');
	const personal = superForm(initial.personal, {
		SPA: true,
		dataType: 'json',
		resetForm: false,
		validators: zod4Client(PersonalContactSchema),
		onUpdate: ({ form }) => {
			if (form.valid) step = 1;
		}
	});
	const contacts = superForm(initial.contacts, {
		SPA: true,
		dataType: 'json',
		resetForm: false,
		validators: zod4Client(ContactPersonsSchema),
		onUpdate: ({ form }) => {
			if (form.valid) step = 2;
		}
	});
	const insurance = superForm(initial.insurance, {
		SPA: true,
		resetForm: false,
		validators: zod4Client(InsuranceDetailsSchema),
		onUpdate: async ({ form }) => {
			if (!form.valid || busy || blocked) return;
			error = '';
			try {
				await onSave(
					registrationSupplements({
						personal: $personalData,
						contacts: $contactData,
						insurance: form.data
					})
				);
			} catch {
				error = 'Review the earlier sections before registering.';
			}
		}
	});
	const { form: personalData, enhance: personalEnhance } = personal;
	const { form: contactData, enhance: contactsEnhance } = contacts;
	const { form: insuranceData, enhance: insuranceEnhance } = insurance;
	$effect(() => {
		draft = $state.snapshot({
			personal: $personalData,
			contacts: $contactData,
			insurance: $insuranceData
		});
	});
	const personalFields = [
		{ key: 'nationality', label: 'Nationality (optional)' },
		{ key: 'state_of_origin', label: 'State of origin (optional)' },
		{ key: 'lga_of_origin', label: 'LGA of origin (optional)' },
		{ key: 'religion', label: 'Religion (optional)' },
		{ key: 'occupation', label: 'Occupation (optional)' },
		{ key: 'education_level', label: 'Education level (optional)' }
	] as const;
	const addressFields = [
		{ key: 'country', label: 'Country (optional)' },
		{ key: 'state', label: 'State (optional)' },
		{ key: 'lga', label: 'LGA (optional)' },
		{ key: 'zip_code', label: 'Postal code (optional)' }
	] as const;
	const groups = [
		{
			key: 'first',
			enabled: 'add_first',
			title: 'First emergency contact',
			label: 'Add an emergency contact'
		},
		{
			key: 'second',
			enabled: 'add_second',
			title: 'Second emergency contact',
			label: 'Add a second emergency contact'
		},
		{ key: 'kin', enabled: 'add_kin', title: 'Next of kin', label: 'Add next of kin' }
	] as const;
	const insuranceFields = [
		{ key: 'insurance_type', label: 'Insurance type' },
		{ key: 'provider_name', label: 'Provider (optional)' },
		{ key: 'enrollee_id', label: 'Enrollee / policy number (optional)' },
		{ key: 'plan_name', label: 'Plan name (optional)' }
	] as const;
</script>

<div class="space-y-5" style="--field-height: 3.5rem; --field-padding-y: 0.625rem;">
	<ol aria-label="Registration sections" class="flex flex-wrap gap-2 text-sm">
		{#each ['Personal & contact', 'Emergency contacts', 'Insurance & review'] as label, i (label)}<li
				aria-current={step === i ? 'step' : undefined}
				class={step === i
					? 'rounded-full bg-primary px-4 py-2 text-primary-foreground'
					: 'rounded-full bg-muted px-4 py-2 text-muted-foreground'}
			>
				{i + 1}. {label}
			</li>{/each}
	</ol>
	<p class="text-sm text-muted-foreground">
		Add the information available now. Optional sections may be left out. The patient is created
		only when you finish registration.
	</p>
	{#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
	{#if step === 0}
		<form use:personalEnhance>
			<fieldset disabled={busy || blocked} class="space-y-5">
				<div class="grid items-start gap-5 lg:grid-cols-2">
					<Card class="p-5"
						><h2 class="font-semibold">Additional personal details</h2>
						<div class="grid gap-4 sm:grid-cols-2">
							{#each personalFields as field (field.key)}<FormField form={personal} name={field.key}
									><InputField
										label={field.label}
										bind:value={$personalData[field.key]}
									/></FormField
								>{/each}
						</div></Card
					>
					<Card class="p-5"
						><h2 class="font-semibold">Contact information</h2>
						<div class="grid gap-4">
							<FormField form={personal} name="primary_phone" class="col-span-full"
								><TelField
									label="Primary phone (optional)"
									defaultCountry="NG"
									bind:value={$personalData.primary_phone}
								/></FormField
							><FormField form={personal} name="secondary_phone" class="col-span-full"
								><TelField
									label="Secondary phone (optional)"
									defaultCountry="NG"
									bind:value={$personalData.secondary_phone}
								/></FormField
							><FormField form={personal} name="email"
								><InputField
									label="Email (optional)"
									type="email"
									autocomplete="email"
									bind:value={$personalData.email}
								/></FormField
							>
						</div></Card
					>
				</div>
				<Card class="p-5"
					><FormField form={personal} name="add_address"
						><CheckField
							label="Add a home address"
							bind:checked={$personalData.add_address}
						/></FormField
					>{#if $personalData.add_address}<FormField form={personal} name="address"
							><TextareaField
								label="Street address"
								bind:value={$personalData.address}
							/></FormField
						>
						<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
							{#each addressFields as field (field.key)}<FormField form={personal} name={field.key}
									><InputField
										label={field.label}
										bind:value={$personalData[field.key]}
									/></FormField
								>{/each}
						</div>{/if}</Card
				>
				<div class="flex flex-wrap justify-between gap-3">
					<Button type="button" variant="secondary" onclick={onBack}>Back to identity review</Button
					><Button type="submit">Continue</Button>
				</div>
			</fieldset>
		</form>
	{:else if step === 1}
		<form use:contactsEnhance>
			<fieldset disabled={busy || blocked} class="space-y-5">
				<div class="grid items-start gap-5 lg:grid-cols-2">
					{#each groups as group (group.key)}<Card class="p-5"
							><h2 class="font-semibold">{group.title}</h2>
							<FormField form={contacts} name={group.enabled}
								><CheckField
									label={group.label}
									bind:checked={$contactData[group.enabled]}
								/></FormField
							>
							{#if $contactData[group.enabled]}
								<div class="grid gap-4 sm:grid-cols-2">
									<FormField form={contacts} name={`${group.key}.full_name` as const}
										><InputField
											label="Full name"
											bind:value={$contactData[group.key].full_name}
										/></FormField
									><FormField form={contacts} name={`${group.key}.relationship_to_patient` as const}
										><InputField
											label="Relationship to patient"
											bind:value={$contactData[group.key].relationship_to_patient}
										/></FormField
									>
									<div class="col-span-full">
										<FormField form={contacts} name={`${group.key}.primary_phone` as const}
											><TelField
												label="Primary phone"
												defaultCountry="NG"
												bind:value={$contactData[group.key].primary_phone}
											/></FormField
										>
									</div>
									<div class="col-span-full">
										<FormField form={contacts} name={`${group.key}.secondary_phone` as const}
											><TelField
												label="Secondary phone (optional)"
												defaultCountry="NG"
												bind:value={$contactData[group.key].secondary_phone}
											/></FormField
										>
									</div>
									<FormField form={contacts} name={`${group.key}.email` as const}
										><InputField
											label="Email (optional)"
											type="email"
											bind:value={$contactData[group.key].email}
										/></FormField
									>
								</div>
								<FormField form={contacts} name={`${group.key}.street_address` as const}
									><TextareaField
										label="Street address (optional)"
										bind:value={$contactData[group.key].street_address}
									/></FormField
								>
							{/if}
						</Card>{/each}
				</div>
				<p class="text-sm text-muted-foreground">
					Next-of-kin information records a contact relationship. It does not establish legal
					guardianship or authority to consent.
				</p>
				<div class="flex flex-wrap justify-between gap-3">
					<Button type="button" variant="secondary" onclick={() => (step = 0)}>Back</Button><Button
						type="submit">Continue</Button
					>
				</div>
			</fieldset>
		</form>
	{:else}
		<form use:insuranceEnhance>
			<fieldset disabled={busy || blocked} class="space-y-5">
				<div class="grid items-start gap-5 lg:grid-cols-2">
					<Card class="p-5"
						><h2 class="font-semibold">Insurance information</h2>
						<FormField form={insurance} name="add_insurance"
							><CheckField
								label="Add insurance details"
								bind:checked={$insuranceData.add_insurance}
							/></FormField
						>{#if $insuranceData.add_insurance}<div class="grid gap-4 sm:grid-cols-2">
								{#each insuranceFields as field (field.key)}<FormField
										form={insurance}
										name={field.key}
										><InputField
											label={field.label}
											bind:value={$insuranceData[field.key]}
										/></FormField
									>{/each}
							</div>
							<p class="text-xs text-muted-foreground">
								These details are recorded as supplied. Coverage and eligibility are not verified
								here.
							</p>{/if}</Card
					>
					<Card class="p-5"
						><h2 class="font-semibold">Review additional information</h2>
						<dl class="grid gap-4 text-sm sm:grid-cols-2">
							{#each [{ label: 'Primary phone', value: $personalData.primary_phone }, { label: 'Email', value: $personalData.email }, { label: 'Home address', value: $personalData.add_address ? $personalData.address : '' }, { label: 'Emergency contact', value: $contactData.add_first ? $contactData.first.full_name : '' }, { label: 'Second emergency contact', value: $contactData.add_second ? $contactData.second.full_name : '' }, { label: 'Next of kin', value: $contactData.add_kin ? $contactData.kin.full_name : '' }] as item (item.label)}<div
								>
									<dt class="text-muted-foreground">{item.label}</dt>
									<dd class="mt-1 font-medium break-words">{item.value || '-'}</dd>
								</div>{/each}
						</dl>
						<p class="text-xs text-muted-foreground">
							Use Back to review or change the earlier sections.
						</p></Card
					>
				</div>
				<div class="flex flex-wrap justify-between gap-3">
					<Button type="button" variant="secondary" onclick={() => (step = 1)}>Back</Button><Button
						type="submit"
						isLoading={busy}>Finish registration</Button
					>
				</div>
			</fieldset>
		</form>
	{/if}
</div>
