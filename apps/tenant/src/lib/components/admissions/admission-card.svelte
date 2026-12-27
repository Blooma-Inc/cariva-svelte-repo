<script lang="ts">
	import Stethoscope from '@lucide/svelte/icons/stethoscope';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import DoorOpen from '@lucide/svelte/icons/door-open';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { admissionAttending, admissionPatient, dischargeOutcome } from '$lib/utils/admissions';
	import AdmissionAssign from './admission-assign.svelte';
	import AdmissionBed from './admission-bed.svelte';
	import AdmissionMenu from './admission-menu.svelte';
	import AdmissionPatient from './admission-patient.svelte';
	let {
		item,
		timezone,
		onOpen
	}: { item: AdmissionItem; timezone: string; onOpen?: (item: AdmissionItem) => void } = $props();
</script>

<Card class="gap-3 p-4">
	<div class="flex items-start justify-between gap-2">
		<AdmissionPatient {item} class="text-base" />
		<AdmissionMenu {item} {timezone} size="icon-lg" class="-mt-2 -mr-2" />
	</div>
	<div class="font-medium"><AdmissionBed {item} /></div>
	<div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
		<span class="flex items-center gap-1"
			><Stethoscope class="size-3" aria-hidden="true" /><span class="sr-only"
				>Attending doctor:</span
			>{admissionAttending(item)}</span
		><span class="flex items-center gap-1"
			><CalendarDays class="size-3" aria-hidden="true" /><span class="sr-only">Admitted:</span
			>{encounterDate(item.admitted_at, timezone)}</span
		>
		{#if item.discharged_at}<span class="flex items-center gap-1"
				><DoorOpen class="size-3" aria-hidden="true" />Discharged {encounterDate(
					item.discharged_at,
					timezone
				)} · {dischargeOutcome(item.discharge_disposition)}</span
			>{/if}
	</div>
	<div class="flex gap-2 empty:hidden">
		<AdmissionAssign {item} {timezone} size="lg" class="flex-1" />
		{#if onOpen}<Button
				size="lg"
				variant="outline"
				class="flex-1"
				aria-label={`Open stay for ${admissionPatient(item)}`}
				onclick={() => onOpen(item)}>Open stay</Button
			>{/if}
	</div>
</Card>
