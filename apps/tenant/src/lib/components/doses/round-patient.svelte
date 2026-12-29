<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import CircleOff from '@lucide/svelte/icons/circle-off';
	import EllipsisVertical from '@lucide/svelte/icons/ellipsis-vertical';
	import Pause from '@lucide/svelte/icons/pause';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import * as DropdownMenu from '@cariva/ui/components/ui/dropdown-menu/index.js';
	import { clockTime, doseDay, doseMoment } from '$lib/utils/doses';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { describeDose } from '$lib/utils/prescription-schedule';
	import { medicationName, prescriptionLabel } from '$lib/utils/prescriptions';
	import { bedLabel, doseKey } from '$lib/utils/round';
	import AllergyNames from './allergy-names.svelte';
	import DoseState from './dose-state.svelte';
	let {
		items,
		scope,
		timezone,
		today,
		showWard,
		canRecord,
		onRecord
	}: {
		items: DoseItem[];
		scope: DoseScope;
		timezone: string;
		today: string;
		showWard: boolean;
		canRecord: (item: DoseItem) => boolean;
		onRecord: (item: DoseItem, outcome: DoseOutcome) => void;
	} = $props();
	const first = $derived(items[0]);
	const headingId = $props.id();
	function amount({ ordered_dose, record }: DoseItem) {
		return describeDose({
			...ordered_dose,
			dose_value: record?.dose_value ?? ordered_dose.dose_value
		});
	}
</script>

<Card class="gap-0 p-0">
	<div class="flex flex-wrap items-start justify-between gap-2 border-b p-4">
		<div class="min-w-0">
			<p class="font-semibold text-primary">{bedLabel(first, showWard)}</p>
			<h2 id={headingId} class="text-base font-semibold break-words">
				{first.patient.display_name}
			</h2>
			<p class="text-xs text-muted-foreground">{first.patient.patient_no}</p>
			{#if items.some((item) => item.allergies_changed_since_order)}<p
					class="mt-2 flex items-center gap-2 font-medium"
				>
					<TriangleAlert class="size-4 shrink-0 text-destructive" aria-hidden="true" />Allergies
					changed after an order was written
				</p>{/if}
		</div>
		<AllergyNames
			{scope}
			patientUid={first.patient.uid}
			revision={first.allergy_summary.list_revision}
			known={first.allergy_summary}
		/>
	</div>
	<ul class="divide-y" aria-labelledby={headingId}>
		{#each items as item (doseKey(item))}
			{@const name = medicationName(item.medication)}
			{@const time = item.scheduled_for ? clockTime(item.scheduled_for, timezone) : ''}
			<li class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
				<div class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 sm:w-52">
					<span class="text-lg font-semibold tabular-nums">{time}</span><DoseState {item} />
					{#if item.scheduled_for && doseDay(item.scheduled_for, timezone) !== today}<p
							class="w-full text-xs text-muted-foreground"
						>
							{encounterDate(item.scheduled_for, timezone)}
						</p>{/if}
				</div>
				<div class="min-w-0 flex-1 space-y-1">
					<p class="font-semibold break-words">{name}</p>
					<p>{amount(item)}</p>
					{#if item.record}<p class="text-xs text-muted-foreground">
							{doseMoment(item.record.occurred_at, timezone, today)} by {item.record.performer_name}
						</p>{/if}
					{#if item.prescription_status !== 'prescribed'}<Badge variant="outline"
							>Order: {prescriptionLabel(item.prescription_status)}</Badge
						>{/if}
				</div>
				{#if canRecord(item)}<div class="flex shrink-0 gap-2">
						<Button
							class="flex-1 sm:w-28"
							variant={item.state === 'upcoming' ? 'outline' : 'default'}
							aria-label={`Give ${name} to ${first.patient.display_name}, ${time}`}
							onclick={() => onRecord(item, 'given')}>Give</Button
						>
						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}<Button
										{...props}
										variant="outline"
										size="icon"
										aria-label={`More choices for ${name} for ${first.patient.display_name}, ${time}`}
										><EllipsisVertical aria-hidden="true" /></Button
									>{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end" class="w-44">
								<DropdownMenu.Item onSelect={() => onRecord(item, 'withheld')}
									><Pause aria-hidden="true" />Withhold</DropdownMenu.Item
								>
								<DropdownMenu.Item onSelect={() => onRecord(item, 'refused')}
									><Ban aria-hidden="true" />Refused</DropdownMenu.Item
								>
								{#if item.state !== 'upcoming'}<DropdownMenu.Item
										onSelect={() => onRecord(item, 'missed')}
										><CircleOff aria-hidden="true" />Missed</DropdownMenu.Item
									>{/if}
							</DropdownMenu.Content>
						</DropdownMenu.Root>
					</div>{/if}
			</li>
		{/each}
	</ul>
</Card>
