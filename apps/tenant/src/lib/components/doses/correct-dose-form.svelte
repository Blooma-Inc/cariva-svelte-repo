<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useDoseAllergies, useDoseOrder } from '$lib/hooks/doses/use-doses';
	import {
		clockTime,
		doseAmount,
		doseDraftSchema,
		doseMoment,
		doseOutcomes,
		dosePayload,
		doseSlot
	} from '$lib/utils/doses';
	import { medicationName } from '$lib/utils/prescriptions';
	import { parseError } from '$lib/utils/errorHandler';
	import type DoseEditorStore from '$lib/store/doses/editor.svelte';
	import AllergyCheck from './allergy-check.svelte';
	import DoseFields from './dose-fields.svelte';
	import OutcomeBadge from './outcome-badge.svelte';
	let {
		context,
		canReplace,
		mutation,
		onSave,
		onCancel,
		onDirty
	}: {
		context: DoseCorrectionContext;
		canReplace: boolean;
		mutation: DoseEditorStore;
		onSave: (payload: CorrectDosePayload) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const item = untrack(() => context.item);
	const order = useDoseOrder(
		() => context,
		() => ({
			patient: context.patientUid,
			encounter: item.encounter_uid,
			prescription: item.prescription_uid
		})
	);
	const allergies = useDoseAllergies(
		() => context,
		() => context.patientUid
	);
	const initial: DoseDraft = {
		outcome: item.outcome,
		dose_value: item.dose_value ?? item.ordered_dose.dose_value,
		earlier: true,
		occurred_at: item.occurred_at,
		reason_code: item.reason_code ?? '',
		note: item.note ?? '',
		allergies_checked: false,
		wrong: '',
		replace: untrack(() => canReplace)
	};
	const changed = $derived(
		mutation.code === 'ADMINISTRATION_ALLERGIES_CHANGED' ||
			(!!order.data &&
				!!allergies.data &&
				order.data.allergy_list_revision !== allergies.data.summary.list_revision)
	);
	const rules = $derived<DoseRules>({
		ordered: item.ordered_dose,
		scheduledFor: item.scheduled_for,
		mustCheckAllergies: changed,
		original: item
	});
	const form = superForm(
		{ ...initial },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(doseDraftSchema(() => rules)),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || mutation.locked || (next.data.replace && !ready)) return;
				await onSave({
					expected_revision: item.revision,
					reason: next.data.wrong,
					replacement:
						next.data.replace && order.data
							? dosePayload(
									next.data,
									rules,
									order.data.revision,
									allergies.data?.summary.list_revision ?? null
								)
							: null
				});
				if (mutation.code === 'ADMINISTRATION_ALLERGIES_CHANGED') $data.allergies_checked = false;
			}
		}
	);
	const { form: data, enhance } = form;
	const ready = $derived(
		!!order.data && !!allergies.data && !order.isFetching && !allergies.isFetching
	);
	const failed = $derived(order.isError ? order : allergies.isError ? allergies : null);
	$effect(() => onDirty(!!$data.wrong));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<div class="space-y-1 rounded-xl border p-4">
			<p class="text-muted-foreground">Entry to correct</p>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span class="text-base font-semibold tabular-nums"
					>{clockTime(doseSlot(item), context.timezone)}</span
				><OutcomeBadge outcome={item.outcome} /><span class="font-medium">{doseAmount(item)}</span>
			</div>
			<p class="font-medium break-words">{medicationName(item.medication)}</p>
			<p class="text-muted-foreground">
				{item.performer_name} · {doseMoment(item.occurred_at, context.timezone, '')}
			</p>
		</div>
		{#if mutation.error}<p
				role="alert"
				class="rounded-xl border border-destructive p-4 break-words"
			>
				{mutation.error}
			</p>{/if}
		<fieldset disabled={mutation.locked} class="space-y-4">
			<FormField {form} name="wrong"
				><TextareaField
					label="What was wrong?"
					rows={3}
					maxlength={1000}
					bind:value={$data.wrong}
				/></FormField
			>
			<p class="text-muted-foreground">
				The wrong entry stays on the chart, struck through, with your name and reason.
			</p>
			{#if canReplace}<FormField {form} name="replace"
					><CheckField
						label="Record the right entry now"
						disabled={mutation.locked}
						bind:checked={$data.replace}
					/></FormField
				>{/if}
			{#if $data.replace}
				{#if failed}<EmptyState
						compact
						bordered
						kind="error"
						title="Couldn’t check the order and allergies"
						description={parseError(failed.error)}
						onAction={() => void failed.refetch()}
					/>
				{:else if !order.data || !allergies.data}<div
						class="space-y-4 rounded-xl border p-4"
						role="status"
						aria-label="Loading the order"
					>
						<Skeleton class="h-14 w-full" /><Skeleton class="h-14 w-full" /><Skeleton
							class="h-14 w-full"
						/>
					</div>
				{:else}
					{#if changed}<AllergyCheck
							{form}
							scope={context}
							patientUid={context.patientUid}
							loading={allergies.isFetching}
							{ready}
							locked={mutation.locked}
						/>{/if}
					<div class="space-y-4 rounded-xl border p-4">
						<FormField {form} name="outcome"
							><SelectField
								type="single"
								label="What happened"
								placeholder="Choose one"
								disabled={mutation.locked}
								selectables={Object.entries(doseOutcomes).map(([value, label]) => ({
									value,
									label,
									enable: true
								}))}
								bind:value={$data.outcome}
							/></FormField
						>
						<DoseFields {form} {rules} timezone={context.timezone} locked={mutation.locked} />
					</div>
				{/if}
			{/if}
		</fieldset>
		<p>
			{item.scheduled_for
				? 'If you do not record the right entry, this dose shows as due or overdue again.'
				: 'If you do not record the right entry, this dose no longer counts as given.'}
		</p>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		><Button
			type="submit"
			size="lg"
			isLoading={mutation.busy}
			disabled={mutation.locked || ($data.replace && !ready)}>Save correction</Button
		>
	</div>
</form>
