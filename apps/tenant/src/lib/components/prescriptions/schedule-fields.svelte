<script lang="ts">
	import { untrack } from 'svelte';
	import type { SuperForm } from 'sveltekit-superforms';
	import {
		now,
		parseDateTime,
		toCalendarDateTime,
		type CalendarDateTime
	} from '@internationalized/date';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { FormField, FormFieldErrors } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { RadioField } from '@cariva/ui/components/form-inputs/radio-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { DateTimeField } from '@cariva/ui/components/date-fields/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import {
		canGiveInVisit,
		scheduleKinds,
		shortcutValue,
		usesDoseTimes
	} from '$lib/utils/prescription-schedule';
	import DoseTimeField from './dose-time-field.svelte';
	let {
		form,
		options,
		timezone,
		inpatient,
		disabled
	}: {
		form: SuperForm<PrescriptionDraft>;
		options: PrescribingOptions;
		timezone: string;
		inpatient: boolean;
		disabled: boolean;
	} = $props();
	const { form: data, errors } = untrack(() => form);
	let start = $state<CalendarDateTime | undefined>(
		untrack(() =>
			$data.starts_at ? parseDateTime($data.starts_at) : toCalendarDateTime(now(timezone))
		)
	);
	let startIncomplete = $state(false);
	const custom = $derived($data.how_often === 'times');
	const startText = $derived(
		$data.how_often === 'once'
			? { heading: 'When should it be given?', now: 'Now' }
			: $data.how_often === 'as_needed'
				? { heading: 'When can it first be given?', now: 'From now' }
				: usesDoseTimes($data.how_often)
					? { heading: 'First dose', now: 'At the next dose time' }
					: { heading: 'First dose', now: 'Now' }
	);
	$effect(() => {
		const value = start && !startIncomplete ? start.toString().slice(0, 16) : '';
		untrack(() => {
			$data.starts_at = $data.start === 'start_set' ? value : '';
		});
	});
	function choose(value: string) {
		const shortcut = options.schedule_shortcuts.find((item) => shortcutValue(item) === value);
		$data.how_often = value;
		$data.times = shortcut ? [...shortcut.times] : value === 'times' ? [''] : [];
		$data.every_days = String(shortcut?.every_days ?? 1);
		if (value === 'once') $data.until_stopped = false;
		if (!canGiveInVisit(value, inpatient)) $data.give_on_site = false;
	}
</script>

<FormField {form} name="how_often"
	><SelectField
		type="single"
		label="How often"
		placeholder="Choose how often"
		selectables={[
			...options.schedule_shortcuts.map((item) => ({
				value: shortcutValue(item),
				label: `${item.code} · ${item.display}`,
				enable: true
			})),
			...scheduleKinds.map((item) => ({ ...item, enable: true }))
		]}
		value={$data.how_often}
		onValueChange={(value: string) => choose(value)}
	/></FormField
>
{#if canGiveInVisit($data.how_often, inpatient)}<FormField {form} name="give_on_site"
		><CheckField
			label="Give during this visit"
			description="Staff give it here. Leave this off if the patient will take it at home. You cannot change it after saving."
			{disabled}
			bind:checked={$data.give_on_site}
		/></FormField
	>{/if}
{#if usesDoseTimes($data.how_often)}
	<div class="space-y-3" role="group" aria-labelledby="dose-times-heading">
		<p id="dose-times-heading" class="text-sm font-medium">Dose times</p>
		<div class="grid grid-cols-2 gap-4 sm:grid-cols-3">
			{#each { length: $data.times.length }, index (index)}
				<div class="flex items-start gap-1">
					<div class="min-w-0 flex-1">
						<DoseTimeField
							label={$data.times.length > 1 ? `Time ${index + 1}` : 'Time'}
							{disabled}
							error={$errors.times?.[index]?.join(' ')}
							bind:value={$data.times[index]}
						/>
					</div>
					{#if custom && $data.times.length > 1}<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							class="mt-3 sm:mt-4"
							aria-label={`Remove time ${index + 1}`}
							onclick={() => ($data.times = $data.times.filter((_, item) => item !== index))}
							><X class="size-3" /></Button
						>{/if}
				</div>
			{/each}
		</div>
		{#if custom && $data.times.length < 24}<Button
				type="button"
				variant="secondary"
				size="sm"
				onclick={() => ($data.times = [...$data.times, ''])}><Plus />Add a time</Button
			>{/if}
	</div>
{/if}
{#if custom}<FormField {form} name="every_days"
		><InputField
			label="Repeat every (days)"
			inputmode="numeric"
			description="1 is every day. 28 is every four weeks."
			bind:value={$data.every_days}
		/></FormField
	>{/if}
{#if $data.how_often === 'interval'}<FormField {form} name="interval_hours"
		><InputField
			label="Hours between doses"
			inputmode="numeric"
			bind:value={$data.interval_hours}
		/></FormField
	>{/if}
{#if $data.how_often === 'as_needed'}
	<FormField {form} name="reason"
		><InputField
			label="Reason it may be needed"
			maxlength={200}
			bind:value={$data.reason}
		/></FormField
	>
	<div class="grid gap-4 sm:grid-cols-2">
		<FormField {form} name="min_interval_hours"
			><InputField
				label="Shortest gap between doses (hours)"
				inputmode="numeric"
				bind:value={$data.min_interval_hours}
			/></FormField
		><FormField {form} name="max_doses_24h"
			><InputField
				label="Most doses in 24 hours"
				inputmode="numeric"
				bind:value={$data.max_doses_24h}
			/></FormField
		>
	</div>
{/if}
{#if $data.how_often}
	<FormField {form} name="start">
		<p id="dose-start-heading" class="text-sm font-medium">{startText.heading}</p>
		<RadioField
			aria-labelledby="dose-start-heading"
			class="grid gap-2 text-sm sm:grid-cols-2 sm:gap-4"
			{disabled}
			items={[
				{ value: 'start_now', label: startText.now },
				{ value: 'start_set', label: 'From a set time' }
			]}
			bind:value={$data.start}
		/>
		<FormFieldErrors />
	</FormField>
	{#if $data.start === 'start_set'}<DateTimeField
			label="Start time"
			description={`Times use ${timezone}.`}
			bind:value={start}
			onEditStateChange={(state) => (startIncomplete = state.incomplete)}
			error={$errors.starts_at?.join(' ')}
			{disabled}
			internal
			required
		/>{/if}
	{#if $data.how_often !== 'once'}
		{#if inpatient}<FormField {form} name="until_stopped"
				><CheckField
					label="Continue until stopped"
					{disabled}
					bind:checked={$data.until_stopped}
				/></FormField
			>{/if}
		{#if !$data.until_stopped}<div class="grid gap-4 sm:grid-cols-2">
				<FormField {form} name="duration_value"
					><InputField
						label="For how long"
						inputmode="numeric"
						bind:value={$data.duration_value}
					/></FormField
				><FormField {form} name="duration_unit"
					><SelectField
						type="single"
						label="Days or weeks"
						placeholder="Choose unit"
						selectables={options.duration_units.map((item) => ({
							value: item.code,
							label: item.display,
							enable: true
						}))}
						bind:value={$data.duration_unit}
					/></FormField
				>
			</div>{/if}
	{/if}
{/if}
