<script lang="ts">
	import { untrack } from 'svelte';
	import FullDetails from './full-registration-details.svelte';
	import {
		blankFullRegistration,
		type RegistrationSupplements
	} from '$lib/utils/patient-supplements';
	import { resolve } from '$app/paths';
	import { z } from 'zod';
	import { CalendarDate, parseDate } from '@internationalized/date';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { Card, CardHeader, CardTitle, CardContent } from '@cariva/ui/components/ui/card/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { RadioField } from '@cariva/ui/components/form-inputs/radio-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { DateField } from '@cariva/ui/components/date-fields/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import Check from '@lucide/svelte/icons/check';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { stores } from '$lib/store/index.svelte';
	import { patients } from '$lib/hooks/patients/fetch-key-factory';
	import { isEstimated, patientBirthDate, patientName } from '$lib/utils/patient-profile';
	import {
		QuickPatientSchema,
		LinkConfirmationSchema,
		registrationBio,
		registrationBirthDate,
		patientSession,
		canQuickRegister,
		currentPatientLink,
		confirmationMethods,
		canDismissMatches,
		type QuickPatient,
		type RegistrationBio
	} from '$lib/utils/patient-registration';
	import BookAppointment from '$lib/components/appointments/book-appointment.svelte';
	import CreateEncounter from '../../[id]/components/create-encounter.svelte';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	let {
		full = false,
		embedded = false,
		onNavigate
	}: { full?: boolean; embedded?: boolean; onNavigate?: () => void } = $props();
	let fullDraft = $state(blankFullRegistration());
	let supplementing = $state(false);
	let pendingReason = $state<string | null>(null);
	const { PatientStore } = stores;
	const client = useQueryClient();
	PatientStore.clearError();
	const session = untrack(() => patientSession(stores));
	const tenant = untrack(() => stores.AppStore.currentTenant.uid ?? '');
	const allowed = $derived(session === patientSession(stores) && canQuickRegister(stores));
	const branch = $derived(encounterBranch(stores));
	let dob = $state<CalendarDate>();
	let checked = $state<RegistrationBio>();
	let matches = $state<PatientExistenceCheckResult>();
	let selected = $state<PatientSearchResultItem>();
	let dismissing = $state(false);
	let result = $state<PatientRegistrationResult>();
	const form = superForm(
		{
			first_name: '',
			last_name: '',
			other_name: '',
			birth_mode: 'known_date' as QuickPatient['birth_mode'],
			date_of_birth: '',
			age_value: '',
			age_unit: 'years' as QuickPatient['age_unit'],
			gender: '' as QuickPatient['gender'],
			nin: ''
		},
		{
			SPA: true,
			dataType: 'json',
			resetForm: false,
			validators: zod4Client(QuickPatientSchema),
			onUpdate: async ({ form }) => {
				if (!form.valid || !allowed) return;
				const bio = registrationBio(form.data);
				const response = await PatientStore.checkExistingPatients(bio, session);
				if (response && allowed) {
					if (checked && JSON.stringify(checked) !== JSON.stringify(bio))
						fullDraft = blankFullRegistration();
					checked = bio;
					matches = response;
					selected = undefined;
					dismissing = false;
				}
			}
		}
	);
	const { form: values, enhance, reset } = form;
	const confirmation = superForm(
		{
			identity_confirmed: false as true,
			confirmation_method: '' as (typeof confirmationMethods)[number]['value'],
			confirmation_note: ''
		},
		{
			SPA: true,
			dataType: 'json',
			resetForm: false,
			validators: zod4Client(LinkConfirmationSchema),
			onUpdate: async ({ form }) => {
				if (!form.valid || !allowed || !selected || !checked) return;
				complete(
					await PatientStore.linkPatientToTenant(
						selected.uid,
						{ ...form.data, bio: checked },
						session
					)
				);
			}
		}
	);
	const { form: attestation, enhance: confirmEnhance, reset: resetConfirmation } = confirmation;
	const dismissal = superForm(
		{ reason: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(
				z.object({
					reason: z
						.string()
						.trim()
						.min(1, 'Explain why these matches are different people.')
						.max(1000)
				})
			),
			onUpdate: async ({ form }) => {
				if (form.valid) await create(form.data.reason);
			}
		}
	);
	const { form: dismissalData, enhance: dismissEnhance, reset: resetDismissal } = dismissal;
	function complete(response: PatientRegistrationResult | undefined) {
		if (!response || !allowed) return;
		result = response;
		void client.invalidateQueries({ queryKey: patients.all(tenant) });
	}
	async function create(
		reason: string | null = null,
		supplements: RegistrationSupplements | undefined = undefined
	) {
		if (
			!allowed ||
			!checked ||
			!matches ||
			(matches.exists && (!canDismissMatches(matches) || !reason))
		)
			return;
		if (full && !supplements) {
			pendingReason = reason;
			supplementing = true;
			return;
		}
		complete(
			await PatientStore.registerPatient(
				{
					bio: checked,
					...supplements,
					dismissed_candidate_uids: matches.candidates.map((candidate) => candidate.uid),
					dismissal_reason: reason,
					was_ambiguous_check: matches.confidence === 'ambiguous'
				},
				session
			)
		);
	}
	function back() {
		if (PatientStore.busy) return;
		supplementing = false;
		matches = undefined;
		selected = undefined;
		dismissing = false;
		resetConfirmation();
		resetDismissal();
		PatientStore.clearError();
	}
	function restart() {
		back();
		checked = undefined;
		result = undefined;
		dob = undefined;
		fullDraft = blankFullRegistration();
		pendingReason = null;
		reset();
	}
	function birthDateLabel(candidate: PatientSearchResultItem) {
		return `${patientBirthDate(candidate)} (${isEstimated(candidate) ? 'estimated' : 'exact'})`;
	}
	function select(candidate: PatientSearchResultItem) {
		selected = candidate;
		dismissing = false;
		resetConfirmation();
		PatientStore.clearError();
	}
</script>

<Card
	class={embedded ? 'gap-4 border-0 bg-transparent py-0' : 'gap-4'}
	style="--field-height: 3.5rem; --field-padding-y: 0.625rem;"
>
	{#if !embedded || result || selected || matches}<CardHeader
			class={embedded ? 'px-0 pb-0' : 'pb-0'}
			><CardTitle
				>{result
					? 'Patient registered'
					: selected
						? 'Confirm patient identity'
						: matches
							? 'Review patient matches'
							: full
								? 'Full registration'
								: 'Quick registration'}</CardTitle
			>
			<p class="text-sm text-muted-foreground">
				{result
					? 'Choose the next step for this patient.'
					: full
						? 'Start with identity matching, then add the available patient details.'
						: 'Essential identity details for a walk-in or appointment.'}
			</p>
		</CardHeader>{/if}
	<CardContent class={embedded ? 'space-y-5 px-0' : 'space-y-5'}>
		{#if !allowed}<p role="alert" class="text-sm">
				Registration requires patient read, registry search, and registration access in the current
				tenant.
			</p>
		{:else}
			{#if PatientStore.error}<div
					role="alert"
					class="space-y-2 rounded-lg border border-destructive/30 p-3 text-sm"
				>
					<p class="text-destructive">{PatientStore.error}</p>
					{#if PatientStore.conflict}<p>
							Return to the details and check for existing patients again. Correct identity
							conflicts or request a records review.
						</p>
						<Button variant="secondary" onclick={back} disabled={PatientStore.busy}
							>Review details</Button
						>{:else}<p>
							Your details are retained. Retry the same action if its outcome is uncertain.
						</p>{/if}
				</div>{/if}
			{#if result && checked}
				<div class="space-y-3 rounded-xl border p-4">
					<Check class="size-6 text-primary" />
					<p class="text-lg font-semibold">
						{[checked.first_name, checked.other_name, checked.last_name].filter(Boolean).join(' ')}
					</p>
					<p class="text-sm">{result.patient_no}</p>
					<Badge variant="secondary"
						>{result.outcome === 'already_linked'
							? 'Already registered here'
							: result.outcome === 'created'
								? full
									? 'Full registration'
									: 'Quick registration'
								: 'Patient linked'}</Badge
					>
					<p class="text-sm text-muted-foreground">
						{registrationBirthDate(checked)} · {checked.gender === 'male' ? 'Male' : 'Female'}
					</p>
				</div>
				<div class="flex flex-wrap gap-2">
					<BookAppointment
						onOpen={onNavigate}
						patient={{
							uid: result.patient_uid,
							label: `${[checked.first_name, checked.last_name].join(' ')} · ${result.patient_no}`
						}}
					/><CreateEncounter
						label="Start visit"
						variant="info"
						patientUid={result.patient_uid}
						branchUid={branch?.branch_uid}
						branchName={branch?.branch_name}
						onOpen={onNavigate}
					/><Button
						variant="secondary"
						href={resolve('/(protected)/patients/[id]', { id: result.patient_uid })}
						onclick={onNavigate}>View patient</Button
					>
				</div>
				<Button variant="link" class="h-auto p-0" onclick={restart}>Register another patient</Button
				>
			{:else if full && supplementing && checked}<div class="rounded-lg bg-muted/50 p-3 text-sm">
					{[checked.first_name, checked.other_name, checked.last_name].filter(Boolean).join(' ')} · {registrationBirthDate(
						checked
					)} · {checked.gender}
				</div>
				<FullDetails
					bind:draft={fullDraft}
					busy={PatientStore.busy}
					blocked={PatientStore.conflict}
					onSave={(value) => create(pendingReason, value)}
					onBack={() => {
						supplementing = false;
						PatientStore.clearError();
					}}
				/>
			{:else if selected && checked}
				<div class="space-y-2 rounded-lg border p-4">
					<p class="font-semibold">{patientName(selected)}</p>
					<p class="text-sm">{birthDateLabel(selected)} · {selected.gender}</p>
					<p class="text-sm text-muted-foreground">
						Confirm these details with the patient, guardian, identity document, or facility record
						before registering them here. This records your confirmation; it does not verify an
						identifier externally.
					</p>
				</div>
				{#if full}<p class="text-sm text-muted-foreground">
						Linking retains this existing patient’s recorded details. This action does not add or
						update supplemental information.
					</p>{/if}
				<form use:confirmEnhance>
					<fieldset disabled={PatientStore.busy || PatientStore.conflict} class="space-y-4">
						<FormField form={confirmation} name="confirmation_method"
							><SelectField
								label="How did you confirm identity?"
								placeholder="Select confirmation method"
								type="single"
								selectables={confirmationMethods.map((method) => ({ ...method, enable: true }))}
								bind:value={$attestation.confirmation_method}
							/></FormField
						><FormField form={confirmation} name="confirmation_note"
							><TextareaField
								label="Confirmation note (optional)"
								maxlength={1000}
								bind:value={$attestation.confirmation_note}
							/></FormField
						><FormField form={confirmation} name="identity_confirmed"
							><CheckField
								label="I checked that this is the correct patient."
								bind:checked={$attestation.identity_confirmed}
							/></FormField
						><Button type="submit" isLoading={PatientStore.busy}>Register with this facility</Button
						>
					</fieldset>
				</form>
				<Button
					variant="secondary"
					disabled={PatientStore.busy}
					onclick={() => {
						selected = undefined;
						PatientStore.clearError();
					}}>Back to matches</Button
				>
			{:else if matches && checked}
				<div class="rounded-lg bg-muted/50 p-3 text-sm">
					Entered: {[checked.first_name, checked.other_name, checked.last_name]
						.filter(Boolean)
						.join(' ')} · {registrationBirthDate(checked)}
					({checked.estimated_age ? 'estimated' : 'exact'}) · {checked.gender}
				</div>
				{#if matches.candidates.length && (checked.estimated_age || matches.candidates.some(isEstimated))}<p
						class="text-sm text-muted-foreground"
					>
						When an age is estimated, matches can be up to 5 years apart.
					</p>{/if}
				{#if matches.confidence === 'ambiguous' || (matches.exists && !matches.candidates.length)}<p
						role="alert"
						class="text-sm"
					>
						The search could not identify a clear set of matches. Add a NIN if available, correct
						the details, or request a records review. No new patient will be created from this
						result.
					</p>
				{:else if matches.candidates.length}
					<p class="text-sm text-muted-foreground">
						Review each match before registering a new patient.
					</p>
					{#each matches.candidates as candidate (candidate.uid)}{@const link = currentPatientLink(
							candidate,
							tenant
						)}
						<div class="space-y-3 rounded-lg border p-4">
							<p class="font-semibold break-words">{patientName(candidate)}</p>
							<p class="text-sm text-muted-foreground">
								{birthDateLabel(candidate)} · {candidate.gender}
							</p>
							<Badge variant="secondary"
								>{link ? 'Already registered here' : 'Not registered here'}</Badge
							>
							<div>
								{#if link}<Button
										variant="secondary"
										href={resolve('/(protected)/patients/[id]', { id: candidate.uid })}
										onclick={onNavigate}>View patient</Button
									>{:else}<Button
										disabled={PatientStore.busy || PatientStore.conflict}
										onclick={() => select(candidate)}>Register with this facility</Button
									>{/if}
							</div>
						</div>{/each}
					{#if canDismissMatches(matches)}{#if dismissing}<form use:dismissEnhance>
								<fieldset disabled={PatientStore.busy || PatientStore.conflict} class="space-y-3">
									<p class="text-sm">
										You are dismissing all {matches.candidates.length} displayed matches as different
										people.
									</p>
									<FormField form={dismissal} name="reason"
										><TextareaField
											label="Reason these are different patients"
											maxlength={1000}
											bind:value={$dismissalData.reason}
										/></FormField
									><Button type="submit" isLoading={PatientStore.busy}
										>{full
											? 'Continue with a distinct patient'
											: 'Register a distinct patient'}</Button
									>
								</fieldset>
							</form>{:else}<Button
								variant="secondary"
								disabled={PatientStore.busy || PatientStore.conflict}
								onclick={() => (dismissing = true)}>None of these is the patient</Button
							>{/if}{/if}
				{:else}<div class="space-y-3">
						<p class="font-medium">No matching patient found</p>
						<p class="text-sm text-muted-foreground">
							Register a new patient using the details above.
						</p>
						<Button
							disabled={PatientStore.busy || PatientStore.conflict}
							isLoading={PatientStore.busy}
							onclick={() => create()}>{full ? 'Continue registration' : 'Register patient'}</Button
						>
					</div>{/if}
				<Button variant="secondary" disabled={PatientStore.busy} onclick={back}
					><ArrowLeft class="size-3" />Back to details</Button
				>
			{:else}
				<form use:enhance class={full ? 'mx-auto w-full max-w-3xl' : undefined}>
					<fieldset disabled={PatientStore.busy} class="grid gap-4 sm:grid-cols-2">
						<FormField {form} name="first_name"
							><InputField
								label="First name"
								maxlength={100}
								autocomplete="given-name"
								bind:value={$values.first_name}
							/></FormField
						>
						<FormField {form} name="last_name"
							><InputField
								label="Last name"
								maxlength={100}
								autocomplete="family-name"
								bind:value={$values.last_name}
							/></FormField
						>
						<FormField {form} name="other_name"
							><InputField
								label="Other name (optional)"
								maxlength={100}
								autocomplete="additional-name"
								bind:value={$values.other_name}
							/></FormField
						>
						<FormField {form} name="gender"
							><SelectField
								label="Gender"
								placeholder="Select gender"
								type="single"
								selectables={[
									{ value: 'male', label: 'Male', enable: true },
									{ value: 'female', label: 'Female', enable: true }
								]}
								bind:value={$values.gender}
							/></FormField
						>
						<div
							role="group"
							aria-labelledby="birth-date-heading"
							class="grid gap-4 sm:col-span-2 sm:grid-cols-2"
						>
							<p id="birth-date-heading" class="text-sm font-medium sm:col-span-2">Date of birth</p>
							<FormField {form} name="birth_mode" class="sm:col-span-2"
								><RadioField
									aria-labelledby="birth-date-heading"
									class="grid gap-2 text-sm sm:grid-cols-2 sm:gap-4"
									disabled={PatientStore.busy}
									items={[
										{ value: 'known_date', label: 'I know the date' },
										{ value: 'estimated_age', label: 'Estimate the age' }
									]}
									bind:value={$values.birth_mode}
								/></FormField
							>
							{#if $values.birth_mode === 'estimated_age'}
								<FormField {form} name="age_value"
									><InputField
										label="Estimated age"
										inputmode="numeric"
										maxlength={3}
										autocomplete="off"
										bind:value={$values.age_value}
									/></FormField
								>
								<FormField {form} name="age_unit"
									><SelectField
										label="Years or months"
										placeholder="Select unit"
										type="single"
										selectables={[
											{ value: 'years', label: 'Years', enable: true },
											{ value: 'months', label: 'Months', enable: true }
										]}
										bind:value={$values.age_unit}
									/></FormField
								>
							{:else}
								<FormField {form} name="date_of_birth" class="sm:col-span-2"
									><DateField
										label="Date of birth"
										disabled={PatientStore.busy}
										value={dob}
										maxValue={parseDate(new Date().toISOString().slice(0, 10))}
										onValueChange={(value) => {
											dob = value;
											$values.date_of_birth = value?.toString() ?? '';
										}}
									/></FormField
								>
							{/if}
						</div>
						<FormField {form} name="nin"
							><InputField
								label="NIN (optional)"
								inputmode="numeric"
								maxlength={11}
								autocomplete="off"
								bind:value={$values.nin}
							/></FormField
						>
						<p class="text-sm text-muted-foreground sm:col-span-2">
							We’ll check for an existing patient before creating a new record. {full
								? 'Then add the available personal, contact, emergency-contact and insurance information.'
								: 'Contact and insurance details are not required for quick registration.'}
						</p>
						<Button type="submit" class="sm:col-span-2" isLoading={PatientStore.busy}
							>Check for existing patient</Button
						>
					</fieldset>
				</form>
			{/if}
		{/if}
	</CardContent>
</Card>
