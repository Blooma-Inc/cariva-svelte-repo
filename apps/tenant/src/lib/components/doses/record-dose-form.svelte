<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useDoseAllergies, useDoseOrder, useDoseRecords } from '$lib/hooks/doses/use-doses';
	import {
		clockTime,
		doseDay,
		doseDraftSchema,
		doseMoment,
		doseOutcomes,
		dosePayload
	} from '$lib/utils/doses';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { medicationName, prescriptionLabel } from '$lib/utils/prescriptions';
	import { parseError } from '$lib/utils/errorHandler';
	import type DoseEditorStore from '$lib/store/doses/editor.svelte';
	import AllergyCheck from './allergy-check.svelte';
	import DoseFields from './dose-fields.svelte';
	import DoseState from './dose-state.svelte';
	let {
		context,
		mutation,
		saved,
		onSave,
		onCancel,
		onDirty,
		onAllergies
	}: {
		context: DoseContext;
		mutation: DoseEditorStore;
		saved: boolean;
		onSave: (payload: RecordDosePayload) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
		onAllergies: () => void;
	} = $props();
	const { item, timezone, outcome } = untrack(() => context);
	const ended = item.prescription_status !== 'prescribed';
	const order = useDoseOrder(
		() => context,
		() => ({
			patient: item.patient.uid,
			encounter: item.encounter_uid,
			prescription: item.prescription_uid
		})
	);
	const allergies = useDoseAllergies(
		() => context,
		() => item.patient.uid
	);
	const history = useDoseRecords(
		() => context,
		() => ({ encounter: item.encounter_uid, prescription: item.prescription_uid }),
		() => !!context.visit && !item.scheduled_for
	);
	const lastGiven = $derived(
		context.visit
			? history.data?.find((entry) => entry.status === 'recorded' && entry.outcome === 'given')
					?.occurred_at
			: item.last_given_at
	);
	const lastDose = $derived(
		lastGiven
			? `Last given ${doseMoment(lastGiven, timezone)}.`
			: !context.visit || history.data
				? 'Not given yet.'
				: history.isFetching
					? 'Checking the last dose.'
					: 'Check the medication chart for earlier doses.'
	);
	const ready = $derived(!!allergies.data && !allergies.isFetching);
	const changed = $derived(
		mutation.code === 'ADMINISTRATION_ALLERGIES_CHANGED' ||
			(outcome === 'given' &&
				(item.allergies_changed_since_order ||
					(!!allergies.data &&
						allergies.data.summary.list_revision !== item.allergy_summary.list_revision)))
	);
	const rules = $derived<DoseRules>({
		ordered: item.ordered_dose,
		scheduledFor: item.scheduled_for,
		mustCheckAllergies: changed
	});
	const initial: DoseDraft = {
		outcome,
		dose_value: item.ordered_dose.dose_value,
		earlier: ended,
		occurred_at: '',
		reason_code: '',
		note: '',
		allergies_checked: false,
		wrong: '',
		replace: false
	};
	const form = superForm(
		{ ...initial },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(doseDraftSchema(() => rules)),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || mutation.locked || saved || !ready || !allergies.data) return;
				await onSave(
					dosePayload(
						next.data,
						rules,
						item.prescription_revision,
						allergies.data.summary.list_revision
					)
				);
				if (mutation.code === 'ADMINISTRATION_ALLERGIES_CHANGED') $data.allergies_checked = false;
			}
		}
	);
	const { form: data, enhance } = form;
	const locked = $derived(mutation.locked || saved);
	$effect(() =>
		onDirty(
			(['dose_value', 'earlier', 'reason_code', 'note', 'allergies_checked'] as const).some(
				(name) => $data[name] !== initial[name]
			)
		)
	);
	const due = $derived.by(() => {
		if (!item.scheduled_for) return '';
		const today = doseDay(new Date().toISOString(), timezone);
		return doseDay(item.scheduled_for, timezone) === today
			? `today, ${clockTime(item.scheduled_for, timezone)}`
			: encounterDate(item.scheduled_for, timezone);
	});
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		{#if mutation.error}<p
				role="alert"
				class="rounded-xl border border-destructive p-4 break-words"
			>
				{mutation.error}
				{#if mutation.nextAllowed}It can be given from {doseMoment(
						mutation.nextAllowed,
						timezone
					)}.{/if}
			</p>{/if}
		{#if allergies.isError}<EmptyState
				compact
				bordered
				kind="error"
				title="Couldn’t check the allergies"
				description={`${parseError(allergies.error)} You cannot save until they load.`}
				onAction={() => void allergies.refetch()}
			/>
		{:else if changed}<AllergyCheck
				{form}
				scope={context}
				patientUid={item.patient.uid}
				loading={allergies.isFetching}
				{ready}
				{locked}
				onView={onAllergies}
			/>{/if}
		<div class="space-y-2 rounded-xl border p-4 sm:p-6">
			<h3 class="text-base font-semibold break-words">{medicationName(item.medication)}</h3>
			<p class="break-words">{item.ordered_dose.dosage_text}</p>
			{#if order.data?.patient_instructions}<p class="break-words whitespace-pre-wrap">
					Instructions: {order.data.patient_instructions}
				</p>{/if}
			{#if item.order_notes}<p class="break-words whitespace-pre-wrap">
					Order note: {item.order_notes}
				</p>{/if}
			{#if order.data}<p class="text-xs text-muted-foreground">
					Ordered by {order.data.prescriber_name} · {encounterDate(
						order.data.authored_at,
						timezone
					)}
				</p>
			{:else if order.isError}<div class="flex flex-wrap items-center gap-2" role="alert">
					<p>Couldn’t load the instructions on this order.</p>
					<Button type="button" size="sm" variant="secondary" onclick={() => void order.refetch()}
						>Load again</Button
					>
				</div>
			{:else}<Skeleton class="h-4 w-48" />{/if}
			<div class="flex flex-wrap items-center gap-2 border-t pt-3 font-medium">
				{#if due}Dose due {due}<DoseState {item} />{:else}Given when needed. {lastDose}{/if}
			</div>
			{#if ended}<p>
					This order has ended ({prescriptionLabel(item.prescription_status).toLowerCase()}). Record
					only what happened before that.
				</p>{/if}
		</div>
		<fieldset disabled={locked} class="space-y-4">
			<DoseFields {form} {rules} {timezone} {locked} />
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button
			type="button"
			size="lg"
			variant="secondary"
			disabled={mutation.busy || saved}
			onclick={onCancel}>Cancel</Button
		><Button
			type="submit"
			size="lg"
			isLoading={mutation.busy || saved}
			disabled={locked || !ready || (changed && !$data.allergies_checked)}
			>Save as {doseOutcomes[outcome].toLowerCase()}</Button
		>
	</div>
</form>
