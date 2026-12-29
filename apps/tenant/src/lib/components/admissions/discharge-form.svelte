<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { admissionPatient, dischargeOutcomes } from '$lib/utils/admissions';
	import { bedName } from '$lib/utils/beds';
	import { DischargeFormSchema, needsOutcomeCheck } from '$lib/validators/admissions';
	import type AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import NoteDraftsAlert from './note-drafts-alert.svelte';
	import OpenSessionsAlert from './open-sessions-alert.svelte';
	let {
		item,
		mutation,
		onSave,
		onCancel,
		onDirty,
		onNotes,
		onSession
	}: {
		item: AdmissionItem;
		mutation: AdmissionEditorStore;
		onSave: (outcome: DischargeOutcome) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
		onNotes?: () => void;
		onSession?: (encounter: string) => void;
	} = $props();
	const form = superForm(
		{ outcome: '' as DischargeOutcome | '', confirmed: false },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(DischargeFormSchema),
			onUpdated: async ({ form: next }) => {
				if (next.valid && next.data.outcome && !mutation.locked) await onSave(next.data.outcome);
			}
		}
	);
	const { form: data, enhance } = form;
	const name = $derived(admissionPatient(item));
	const confirmation = $derived(
		$data.outcome === 'deceased'
			? `Yes, ${name} has died.`
			: $data.outcome === 'absconded'
				? `Yes, ${name} left without being discharged.`
				: `Yes, ${name} is leaving against medical advice.`
	);
	const drafts = $derived(mutation.code === 'ENCOUNTER_HAS_NOTE_DRAFTS');
	$effect(() => onDirty(!!$data.outcome));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<fieldset disabled={mutation.locked}>
			<FormField {form} name="outcome"
				><SelectField
					type="single"
					label="Outcome"
					placeholder="Choose an outcome"
					disabled={mutation.locked}
					selectables={Object.entries(dischargeOutcomes).map(([value, label]) => ({
						value,
						label,
						enable: true
					}))}
					bind:value={
						() => $data.outcome,
						(value) => {
							$data.outcome = value as DischargeOutcome;
							$data.confirmed = false;
						}
					}
				/></FormField
			>
		</fieldset>
		{#if drafts}<NoteDraftsAlert
				title="The patient was not discharged"
				detail="This stay has a clinical note draft. Finalize or discard it, then try again. Your choice is kept."
				onOpen={onNotes}
			/>
		{:else if mutation.code === 'ENCOUNTER_HAS_ACTIVE_SESSIONS'}<OpenSessionsAlert
				{item}
				onOpen={onSession}
			/>
		{:else if mutation.error}<div
				role="alert"
				class="space-y-1 rounded-xl border border-destructive p-4"
			>
				<p class="font-semibold">The patient was not discharged</p>
				<p class="break-words">{mutation.error}</p>
			</div>{/if}
		<p class="text-muted-foreground">
			This ends the hospital stay{item.current_bed
				? ` and frees ${bedName(item.current_bed.bed_label)} for cleaning`
				: ''}. It cannot be undone here.
		</p>
		{#if $data.outcome && needsOutcomeCheck($data.outcome)}<div
				class="space-y-4 rounded-xl border border-destructive p-4"
			>
				<p class="font-semibold">Check this outcome</p>
				<p>
					You chose <strong>{dischargeOutcomes[$data.outcome]}</strong>. This becomes part of the
					patient’s record.
				</p>
				<FormField {form} name="confirmed"
					><CheckField
						label={confirmation}
						disabled={mutation.locked}
						bind:checked={$data.confirmed}
					/></FormField
				>
			</div>{/if}
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		><Button
			type="submit"
			size="lg"
			variant={mutation.error ? 'default' : 'destructive'}
			isLoading={mutation.busy}
			disabled={mutation.locked ||
				!$data.outcome ||
				(needsOutcomeCheck($data.outcome) && !$data.confirmed)}
			>{mutation.error ? 'Try again' : 'Discharge patient'}</Button
		>
	</div>
</form>
