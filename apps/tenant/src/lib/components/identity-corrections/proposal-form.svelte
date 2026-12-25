<script lang="ts">
	import { untrack, onDestroy } from 'svelte';
	import Send from '@lucide/svelte/icons/send';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import ClipboardList from '@lucide/svelte/icons/clipboard-list';
	import { resolve } from '$app/paths';
	import StatusBadge from './status-badge.svelte';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { parseDate, type CalendarDate } from '@internationalized/date';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { FormField, FormFieldErrors } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Checkbox } from '@cariva/ui/components/ui/checkbox/index.js';
	import { DateField } from '@cariva/ui/components/date-fields/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import {
		IdentityProposalSchema,
		identityFields,
		type IdentityField,
		type IdentityProposal
	} from '$lib/utils/identity-proposal';
	import {
		canApplyCorrection,
		canReadCorrections,
		correctionSession
	} from '$lib/utils/identity-corrections';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { appointments } from '$lib/hooks/appointments/fetch-key-factory';
	import { corrections } from '$lib/hooks/identity-corrections/fetch-key-factory';
	import { patients } from '$lib/hooks/patients/fetch-key-factory';
	import { isEstimated, patientAge } from '$lib/utils/patient-profile';
	import CreateStore from '$lib/store/identity-corrections/create.svelte';
	let {
		patient,
		onClose,
		busy = $bindable()
	}: { patient: LinkedTenantPatientDetails; onClose: () => void; busy?: boolean } = $props();
	const initial = untrack(() => $state.snapshot(patient));
	const session = untrack(() => correctionSession(stores));
	let submitted = $state<Pick<IdentityCorrection, 'uid' | 'status' | 'outcome'> | null>(null);
	const canApply = $derived(canApplyCorrection(stores));
	const applied = $derived(submitted?.outcome === 'applied');
	const canTrack = $derived(session === correctionSession(stores) && canReadCorrections(stores));
	const mutation = new CreateStore(stores, session, initial.patient_uid, initial.uid);
	const client = useQueryClient();
	$effect(() => {
		busy = mutation.busy;
	});
	const allowed = $derived(
		!!session &&
			session === correctionSession(stores) &&
			stores.PermissionStore.can(PERMISSIONS.CORRECTIONS_CREATE)
	);
	let dob = $state<CalendarDate | undefined>(
		untrack(() =>
			isEstimated(initial.patient) ? undefined : parseDate(initial.patient.date_of_birth)
		)
	);
	const form = superForm<IdentityProposal>(
		{
			selected: [] as IdentityField[],
			first_name: initial.patient.first_name,
			last_name: initial.patient.last_name,
			other_name: initial.patient.other_name ?? '',
			date_of_birth: isEstimated(initial.patient) ? '' : initial.patient.date_of_birth,
			gender: initial.patient.gender,
			nin: '',
			reason: '',
			verification_method: 'patient_or_guardian',
			verification_reference: ''
		},
		{
			SPA: true,
			dataType: 'json',
			resetForm: false,
			validators: zod4Client(IdentityProposalSchema),
			onUpdate: async ({ form }) => {
				if (!form.valid || !allowed || mutation.busy || initial.identity_revision === undefined)
					return;
				const result = await mutation.create(form.data, initial.identity_revision);
				if (result) {
					submitted = { uid: result.uid, status: result.status, outcome: result.outcome };
					toast.success(
						result.outcome === 'applied'
							? 'Patient details updated.'
							: 'Correction sent for review.'
					);
					if (result.outcome === 'applied') await refreshPatient();
					await client.invalidateQueries({
						queryKey: corrections.root(session)
					});
				}
			}
		}
	);
	const { form: values, enhance } = form;
	onDestroy(() => mutation.dispose());
	$effect(() => {
		if (!allowed) mutation.dispose();
	});
	async function refreshPatient() {
		const tenant = initial.tenant_uid,
			branch = encounterBranch(stores)?.branch_uid;
		await Promise.all(
			[
				patients.all(tenant),
				...(branch ? [encounters.all(tenant, branch), appointments.all(tenant, branch)] : [])
			].map((queryKey) => client.invalidateQueries({ queryKey }))
		);
	}
	function close() {
		if (!busy) onClose();
	}
</script>

<form
	method="POST"
	use:enhance
	class="flex min-h-0 flex-1 flex-col overflow-hidden"
	style="--field-height:3.5rem;--field-padding-y:.625rem"
>
	{#if submitted}<div
			class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
			role="status"
		>
			<CircleCheck class="size-8 text-primary" aria-hidden="true" />
			<div>
				<h2 class="text-lg font-semibold">
					{applied ? 'Details updated' : 'This change needs review before it appears'}
				</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					{applied
						? 'The corrected identity details are now on the patient record.'
						: `The patient record stays as it is until then.${canTrack ? ' You can follow it in Requests.' : ''}`}
				</p>
			</div>
			{#if !applied}<StatusBadge status={submitted.status} />{/if}
			<div class="text-sm">
				<p class="text-muted-foreground">Request reference</p>
				<p class="mt-1 font-medium break-all">{submitted.uid}</p>
			</div>
			{#if !canTrack && !applied}<p class="rounded-lg border bg-muted p-3 text-sm">
					Your account can submit requests but cannot view request history. Contact your
					administrator to enable tracking.
				</p>{/if}
		</div>
		<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
			<Button variant="secondary" onclick={close}>Close</Button>{#if canTrack}<Button
					variant="secondary"
					href={`${resolve('/(protected)/patients/[id]', { id: initial.patient_uid })}?tab=corrections`}
					onclick={onClose}
					><ClipboardList class="size-3" aria-hidden="true" />View request history</Button
				>{#if !applied}<Button href={resolve('/(protected)/patients/requests')} onclick={onClose}
						><ClipboardList class="size-3" aria-hidden="true" />Open Requests</Button
					>{/if}{/if}
		</div>
	{:else}
		<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
			<p class="text-sm text-muted-foreground">
				Select the fields that need correcting. Some changes need review before they appear.
			</p>
			<fieldset disabled={!allowed || mutation.busy || mutation.conflict} class="space-y-4">
				<FormField {form} name="selected"
					><div class="space-y-4">
						{#each identityFields as field (field.key)}<div class="space-y-3">
								<label class="flex items-center gap-3 text-sm font-medium"
									><Checkbox
										checked={$values.selected.includes(field.key)}
										onCheckedChange={(checked) => {
											$values.selected = checked
												? [...$values.selected, field.key]
												: $values.selected.filter((key) => key !== field.key);
										}}
									/>Correct {field.label}</label
								>
								{#if $values.selected.includes(field.key)}<FormField {form} name={field.key}
										>{#if field.key === 'date_of_birth'}<DateField
												label={field.label}
												value={dob}
												maxValue={parseDate(new Date().toISOString().slice(0, 10))}
												onValueChange={(value) => {
													dob = value;
													$values.date_of_birth = value?.toString() ?? '';
												}}
												description={isEstimated(initial.patient)
													? `Recorded as an estimate: ${patientAge(initial.patient).toLowerCase()}. Enter the real date.`
													: undefined}
											/>{:else if field.key === 'gender'}<SelectField
												type="single"
												label="Gender"
												placeholder="Select gender"
												bind:value={$values.gender}
												selectables={[
													{ value: 'male', label: 'Male', enable: true },
													{ value: 'female', label: 'Female', enable: true }
												]}
											/>{:else}<InputField
												label={field.label}
												bind:value={$values[field.key]}
											/>{/if}</FormField
									>{/if}
							</div>{/each}
					</div>
					<FormFieldErrors /></FormField
				>
				<FormField {form} name="reason"
					><TextareaField label="Reason for correction" bind:value={$values.reason} /></FormField
				>
				<FormField {form} name="verification_method"
					><SelectField
						type="single"
						label="Verification method"
						placeholder="Select method"
						bind:value={$values.verification_method}
						selectables={[
							{ value: 'patient_or_guardian', label: 'Patient or guardian', enable: true },
							{ value: 'identity_document', label: 'Identity document', enable: true },
							{ value: 'facility_record', label: 'Facility record', enable: true }
						]}
					/></FormField
				>
				<FormField {form} name="verification_reference"
					><InputField
						label="Verification reference (optional)"
						bind:value={$values.verification_reference}
					/></FormField
				>
			</fieldset>
		</div>
		{#if mutation.error}<p role="alert" class="px-4 py-3 text-sm text-destructive sm:px-6">
				{mutation.error}
			</p>{/if}
		<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
			<Button type="button" variant="secondary" disabled={mutation.busy} onclick={close}
				>Close</Button
			><Button
				type="submit"
				disabled={!allowed || mutation.busy || mutation.conflict || !initial.identity_revision}
				><Send class="size-3" aria-hidden="true" />{mutation.busy
					? 'Submitting…'
					: canApply
						? 'Save correction'
						: 'Submit correction request'}</Button
			>
		</div>
	{/if}
</form>
