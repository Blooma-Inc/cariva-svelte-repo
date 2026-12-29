<script lang="ts">
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { describeStoredSchedule } from '$lib/utils/prescription-schedule';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import {
		medicationName,
		medicationSource,
		prescriptionCourse,
		prescriptionLabel
	} from '$lib/utils/prescriptions';
	let { item, timezone }: { item: PrescriptionItem; timezone: string } = $props();
	const schedule = $derived(describeStoredSchedule(item, timezone));
</script>

<div class="space-y-3 text-sm">
	<h3 class="font-semibold break-words">{medicationName(item.medication)}</h3>
	<Badge variant={item.status === 'entered-in-error' ? 'destructive' : 'secondary'}
		>{prescriptionLabel(item.status)}</Badge
	>
	{#if item.give_on_site}<Badge variant="outline">Give during the visit</Badge>{/if}
	<p class="break-words whitespace-pre-wrap">{item.dosage_text}</p>
	{#if !item.schedule && item.status === 'prescribed'}<p>
			No dose times. Write a new order to give this on the ward.
		</p>{/if}
	<dl class="space-y-2">
		{#if schedule}<div>
				<dt class="text-muted-foreground">Schedule</dt>
				<dd class="break-words">{schedule}</dd>
			</div>{/if}
		{#if item.schedule || item.duration_value === null}<div>
				<dt class="text-muted-foreground">Course</dt>
				<dd>{prescriptionCourse(item, timezone)}</dd>
			</div>{/if}
		<div>
			<dt class="text-muted-foreground">Patient instructions</dt>
			<dd class="break-words whitespace-pre-wrap">{item.patient_instructions}</dd>
		</div>
		{#if item.notes}<div>
				<dt class="text-muted-foreground">Additional notes</dt>
				<dd class="break-words whitespace-pre-wrap">{item.notes}</dd>
			</div>{/if}
		<div>
			<dt class="text-muted-foreground">Prescriber</dt>
			<dd>{item.prescriber_name} · {encounterDate(item.authored_at, timezone)}</dd>
		</div>
		<div>
			<dt class="text-muted-foreground">Product reference</dt>
			<dd>
				{medicationSource(item.medication)}
				{item.medication.code} · {item.medication.version}
			</dd>
		</div>
	</dl>
	{#if item.status_reason}<div class="space-y-1 rounded-lg border p-3">
			<p class="break-words whitespace-pre-wrap">Reason: {item.status_reason}</p>
			<p class="text-xs text-muted-foreground">
				{item.status_changed_by_name ?? 'Actor unavailable'} · {encounterDate(
					item.status_changed_at,
					timezone
				)}
			</p>
			{#if item.no_administrations_confirmed}<p class="text-xs">
					The clinician confirmed that no administrations had occurred.
				</p>{/if}
		</div>{/if}
	<p class="text-xs text-muted-foreground">
		Prescribing records do not confirm dispensing or actual medication use.
	</p>
</div>
