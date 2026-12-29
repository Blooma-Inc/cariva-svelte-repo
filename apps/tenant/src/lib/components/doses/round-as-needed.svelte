<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { doseMoment } from '$lib/utils/doses';
	import { medicationName } from '$lib/utils/prescriptions';
	import { bedLabel } from '$lib/utils/round';
	import AllergyNames from './allergy-names.svelte';
	let {
		item,
		scope,
		timezone,
		today,
		showWard,
		clock,
		canRecord,
		onRecord
	}: {
		item: DoseItem;
		scope: DoseScope;
		timezone: string;
		today: string;
		showWard: boolean;
		clock: number;
		canRecord: boolean;
		onRecord: (item: DoseItem, outcome: DoseOutcome) => void;
	} = $props();
	const name = $derived(medicationName(item.medication));
	const wait = $derived(
		item.next_allowed_at && Date.parse(item.next_allowed_at) > clock ? item.next_allowed_at : ''
	);
</script>

<Card class="flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
	<div class="min-w-0 space-y-1">
		<p class="text-xs font-semibold text-primary">
			{bedLabel(item, showWard)} · {item.patient.display_name}
		</p>
		<h3 class="font-semibold break-words">{name}</h3>
		<p class="break-words">{item.ordered_dose.dosage_text}</p>
		<p class="text-xs text-muted-foreground">
			{item.last_given_at
				? `Last given ${doseMoment(item.last_given_at, timezone, today)}`
				: 'Not given yet'}
		</p>
		<AllergyNames
			{scope}
			patientUid={item.patient.uid}
			revision={item.allergy_summary.list_revision}
			known={item.allergy_summary}
		/>
	</div>
	<div class="flex shrink-0 flex-col gap-2 sm:items-end">
		<p class="font-medium">
			{wait ? `Can be given from ${doseMoment(wait, timezone, today)}` : 'Can be given now'}
		</p>
		{#if canRecord}<Button
				class="sm:w-28"
				disabled={!!wait}
				aria-label={`Give ${name} to ${item.patient.display_name}`}
				onclick={() => onRecord(item, 'given')}>Give</Button
			>{/if}
	</div>
</Card>
