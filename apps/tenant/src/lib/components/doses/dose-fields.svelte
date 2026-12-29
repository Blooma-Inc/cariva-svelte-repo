<script lang="ts">
	import { untrack } from 'svelte';
	import {
		now,
		parseAbsolute,
		toCalendarDateTime,
		toZoned,
		type CalendarDateTime
	} from '@internationalized/date';
	import type { SuperForm } from 'sveltekit-superforms';
	import { DateTimeField } from '@cariva/ui/components/date-fields/index.js';
	import { FormField, FormFieldErrors } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { RadioField } from '@cariva/ui/components/form-inputs/radio-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useMedicationOptions } from '$lib/hooks/prescriptions/use-prescriptions';
	import { useClock } from '$lib/hooks/app/use-clock.svelte';
	import { clockTime, doseNoteReason, needsDoseReason } from '$lib/utils/doses';
	import { doseUnit } from '$lib/utils/prescription-schedule';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		form,
		rules,
		timezone,
		locked
	}: {
		form: SuperForm<DoseDraft>;
		rules: DoseRules;
		timezone: string;
		locked: boolean;
	} = $props();
	const { form: data, errors } = untrack(() => form);
	const options = useMedicationOptions(() => true);
	const clock = useClock();
	const given = $derived($data.outcome === 'given');
	const reasons = $derived(options.data?.data.administration_reasons?.[$data.outcome] ?? []);
	const needsReason = $derived(needsDoseReason($data, rules, clock.value));
	const noteReason = $derived(doseNoteReason($data, rules, clock.value));
	const questions: Record<string, string> = {
		given: 'Why was the dose smaller or early?',
		withheld: 'Why is this dose being withheld?',
		refused: 'Who refused it?',
		missed: 'Why was this dose missed?'
	};
	const minute = { second: 0, millisecond: 0 };
	let time = $state<CalendarDateTime | undefined>(
		untrack(() => {
			const { earlier, occurred_at } = $data;
			if (earlier && !occurred_at) return undefined;
			const start = occurred_at ? parseAbsolute(occurred_at, timezone) : now(timezone);
			return toCalendarDateTime(start.set(minute));
		})
	);
	function setTime(next: CalendarDateTime | undefined) {
		time = next;
		try {
			$data.occurred_at = next ? toZoned(next, timezone, 'reject').toDate().toISOString() : '';
		} catch {
			$data.occurred_at = '';
		}
	}
	untrack(() => setTime(time));
	$effect(() => {
		const code = $data.reason_code;
		if (options.data && code && !reasons.some((reason) => reason.code === code))
			untrack(() => ($data.reason_code = ''));
	});
</script>

{#if given}<FormField {form} name="dose_value"
		><InputField
			label={`Dose given (${doseUnit('2', rules.ordered.dose_unit)})`}
			type="text"
			inputmode="decimal"
			autocomplete="off"
			disabled={locked}
			description="Filled in from the order. A smaller dose needs a reason. A bigger dose needs a new order."
			bind:value={$data.dose_value}
		/></FormField
	>{/if}
{#if needsReason}<FormField {form} name="reason_code">
		<p id="dose-reason-heading" class="font-medium">
			{questions[$data.outcome] ?? 'What was the reason?'}
		</p>
		{#if options.isPending}<div class="space-y-2" role="status" aria-label="Loading reasons">
				{#each [0, 1, 2] as row (row)}<Skeleton class="h-11 w-full" />{/each}
			</div>
		{:else if !reasons.length}<EmptyState
				compact
				kind="error"
				title="Couldn’t load the reasons"
				description={options.isError
					? parseError(options.error)
					: 'The list of reasons is empty. Try again.'}
				onAction={() => void options.refetch()}
			/>
		{:else}<RadioField
				aria-labelledby="dose-reason-heading"
				class="grid gap-2 text-sm"
				disabled={locked}
				items={reasons.map((reason) => ({ value: reason.code, label: reason.display }))}
				bind:value={$data.reason_code}
			/>{/if}
		<FormFieldErrors />
	</FormField>
	<FormField {form} name="note"
		><TextareaField
			label={noteReason ? `Note (needed for ${noteReason})` : 'Note (optional)'}
			rows={3}
			maxlength={1000}
			disabled={locked}
			bind:value={$data.note}
		/></FormField
	>{/if}
{#if !rules.original}<div class="space-y-3">
		{#if !$data.earlier}<p>
				<strong class="font-semibold">{given ? 'Time given:' : 'Time:'}</strong>
				now, {clockTime(new Date(clock.value).toISOString(), timezone)}
			</p>{/if}
		<FormField {form} name="earlier"
			><CheckField
				label="Enter an earlier time"
				disabled={locked}
				bind:checked={$data.earlier}
			/></FormField
		>
	</div>{/if}
{#if $data.earlier}<FormField {form} name="occurred_at"
		><DateTimeField
			label={given ? 'Time given' : 'Time'}
			value={time}
			onValueChange={setTime}
			onEditStateChange={({ incomplete }) => {
				if (incomplete) $data.occurred_at = '';
			}}
			disabled={locked}
			internal
			required
			error={$errors.occurred_at?.join(' ')}
		/></FormField
	>
	<p class="text-xs text-muted-foreground">Times use {timezone}.</p>{/if}
