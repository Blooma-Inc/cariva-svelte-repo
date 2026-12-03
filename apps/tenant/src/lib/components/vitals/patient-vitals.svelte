<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { usePatientVitals } from '$lib/hooks/vitals/use-patient-vitals';
	import { stores } from '$lib/store/index.svelte';
	import { canReadPatientVitals, patientVitalsTimezone } from '$lib/utils/patient-vitals';
	import { parseError } from '$lib/utils/errorHandler';
	import { vitalFields } from '$lib/validators/vitals';
	import VitalsReadingCard from './vitals-reading-card.svelte';
	let { scope }: { scope: PatientVitalsScope } = $props();
	let offset = $state(0);
	const query = usePatientVitals(
		() => scope,
		() => ({ limit: 10, offset })
	);
	const allowed = $derived(canReadPatientVitals(stores));
	const total = $derived(query.data?.meta?.total ?? 0);
	$effect(() => {
		if (query.isSuccess && offset > 0 && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
</script>

<div class="space-y-4">
	<div class="space-y-1">
		<h2 class="text-base font-semibold">Vitals history</h2>
		<p class="text-sm text-muted-foreground">
			Readings from visits across this organization’s branches.
		</p>
		<p class="text-xs text-muted-foreground">
			Times use each originating branch’s timezone, or UTC when unavailable.
		</p>
	</div>
	{#if !allowed}
		<EmptyState
			compact
			title="Vitals history access unavailable"
			description="Your permission or session changed."
		/>
	{:else if query.isPending}
		<div class="space-y-4" aria-label="Loading vitals history">
			{#each [0, 1] as row (row)}
				<Card class="gap-4 p-4">
					<div class="space-y-2">
						{#each [0, 1, 2, 3] as line (line)}<Skeleton class="h-4 w-48" />{/each}
					</div>
					<div class="grid grid-cols-2 gap-4">
						{#each vitalFields as field (field.key)}<div class="space-y-2">
								<Skeleton class="h-4 w-24" /><Skeleton class="h-5 w-20" />
							</div>{/each}
					</div>
				</Card>
			{/each}
		</div>
	{:else if query.isError}
		<EmptyState
			compact
			kind="error"
			title="Couldn’t load vitals history"
			description={parseError(query.error)}
			onAction={() => {
				void query.refetch();
			}}
		/>
	{:else if !query.data?.data.length}
		<EmptyState
			compact
			title="No vitals recorded"
			description="Readings recorded during this patient’s visits will appear here."
		/>
	{:else}
		<ol class="space-y-4" aria-label="Patient vitals history">
			{#each query.data.data as item (item.uid)}
				<li>
					<VitalsReadingCard {item} timezone={patientVitalsTimezone(item)}>
						{#snippet context()}
							<p class="text-sm font-medium">
								{item.branch.name ?? 'Branch details unavailable'} · {item.encounter_no ??
									'Encounter number unavailable'}
							</p>
							<p class="text-xs text-muted-foreground">Timezone: {patientVitalsTimezone(item)}</p>
							<p class="text-xs text-muted-foreground">
								Measured by {item.performer?.display_name ?? 'Observer not available'}
							</p>
						{/snippet}
					</VitalsReadingCard>
				</li>
			{/each}
		</ol>
		{#if total > 10}<div class="flex items-center justify-between gap-2">
				<Button
					variant="secondary"
					disabled={offset === 0 || query.isFetching}
					onclick={() => (offset -= 10)}>Previous</Button
				>
				<span class="text-xs text-muted-foreground"
					>{offset + 1}–{Math.min(offset + 10, total)} of {total}</span
				>
				<Button
					variant="secondary"
					disabled={offset + 10 >= total || query.isFetching}
					onclick={() => (offset += 10)}>Next</Button
				>
			</div>{/if}
	{/if}
</div>
