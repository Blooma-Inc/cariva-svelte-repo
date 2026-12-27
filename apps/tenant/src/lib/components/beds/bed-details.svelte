<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { admissionAttending, admissionPatient } from '$lib/utils/admissions';
	import { bedName } from '$lib/utils/beds';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import BedStateLabel from './bed-state.svelte';
	let {
		bed,
		timezone,
		occupant,
		loading,
		error,
		onRefresh,
		onOpenStay,
		onTransfer,
		onRelease,
		onClose
	}: {
		bed: BedItem;
		timezone: string;
		occupant: AdmissionItem | null;
		loading: boolean;
		error: string;
		onRefresh: () => void;
		onOpenStay?: () => void;
		onTransfer?: () => void;
		onRelease?: () => void;
		onClose: () => void;
	} = $props();
	const name = $derived(bedName(bed.label));
</script>

<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
	{#if loading}<div class="space-y-4" role="status" aria-label="Loading patient">
			<Skeleton class="h-5 w-24" />
			<Card class="gap-3 p-4"
				><Skeleton class="h-6 w-40" /><Skeleton class="h-4 w-28" /><Skeleton
					class="h-10 w-48"
				/><Skeleton class="h-10 w-48" /><Skeleton class="h-11 w-32" /></Card
			>
		</div>
	{:else if error}<EmptyState
			compact
			kind="error"
			title="Couldn’t load the patient in this bed"
			description={error}
			onAction={onRefresh}
		/>
	{:else if !occupant}<EmptyState
			compact
			kind="error"
			title="This bed may have changed"
			description="No current inpatient is listed in this bed. Refresh to check it again."
			actionLabel="Refresh"
			onAction={onRefresh}
		/>
	{:else}<BedStateLabel state="occupied" />
		<Card class="gap-3 p-4">
			<div>
				<p class="text-base font-semibold">{admissionPatient(occupant)}</p>
				<p class="text-muted-foreground">
					{occupant.patient?.patient_no ?? 'Patient number unavailable'}
				</p>
			</div>
			<dl class="space-y-2">
				<div>
					<dt class="text-muted-foreground">Attending doctor</dt>
					<dd>{admissionAttending(occupant)}</dd>
				</div>
				{#if occupant.current_bed}<div>
						<dt class="text-muted-foreground">In this bed since</dt>
						<dd>{encounterDate(occupant.current_bed.assigned_at, timezone)}</dd>
					</div>{/if}
			</dl>
			{#if onOpenStay}<Button size="lg" variant="outline" class="w-fit" onclick={onOpenStay}
					>Open stay</Button
				>{/if}
		</Card>
		{#if onTransfer || onRelease}<dl class="space-y-2 border-t pt-4">
				{#if onTransfer}<div>
						<dt class="font-medium">Transfer</dt>
						<dd class="text-muted-foreground">
							Move the patient to another bed. {name} goes to cleaning.
						</dd>
					</div>{/if}
				{#if onRelease}<div>
						<dt class="font-medium">Release</dt>
						<dd class="text-muted-foreground">
							Use only if this bed was assigned by mistake. {name} is available again.
						</dd>
					</div>{/if}
			</dl>{/if}{/if}
</div>
<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
	{#if occupant && !loading && !error && (onTransfer || onRelease)}
		{#if onRelease}<Button size="lg" variant="secondary" onclick={onRelease}>Release</Button>{/if}
		{#if onTransfer}<Button size="lg" onclick={onTransfer}>Transfer</Button>{/if}
	{:else}<Button size="lg" variant="secondary" onclick={onClose}>Close</Button>{/if}
</div>
