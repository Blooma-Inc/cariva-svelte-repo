<script lang="ts">
	import { untrack } from 'svelte';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useAllergyEvents } from '$lib/hooks/allergies/use-allergies';
	import {
		canReadAllergies,
		allergyLabel,
		assessmentLabels,
		allergyBranchLabel
	} from '$lib/utils/allergies';
	import { stores } from '$lib/store/index.svelte';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import Content from './allergy-content.svelte';
	let {
		scope,
		kind,
		uid = '',
		encounterUid,
		timezone = 'UTC'
	}: {
		scope: AllergyScope;
		kind: 'history' | 'reviews';
		uid?: string;
		encounterUid?: string;
		timezone?: string;
	} = $props();
	let offset = $state(0);
	const query = useAllergyEvents(
		() => scope,
		untrack(() => kind),
		() => ({ limit: 10, offset, ...(encounterUid ? { encounter_uid: encounterUid } : {}) }),
		() => uid
	);
	const total = $derived(query.data?.meta?.total ?? 0);
	$effect(() => {
		if (query.isSuccess && offset >= total && offset)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
</script>

<div class="space-y-3">
	<h3 class="text-sm font-semibold">
		{kind === 'history'
			? 'Record changes'
			: encounterUid
				? 'Reviews during this encounter'
				: 'Review history'}
	</h3>
	{#if !canReadAllergies(stores, scope)}<EmptyState
			compact
			title="Allergy access unavailable"
			description="Your permission or session changed."
		/>
	{:else if query.isPending}<Skeleton class="h-24 w-full" />
	{:else if query.isError}<EmptyState
			compact
			kind="error"
			title="Couldn’t load allergy history"
			description={parseError(query.error)}
			onAction={() => {
				void query.refetch();
			}}
		/>
	{:else if !query.data?.data.length}<EmptyState
			compact
			title={encounterUid ? 'No review recorded for this encounter' : 'No history recorded'}
			description="Recording an individual risk does not review the full allergy list."
		/>
	{:else}
		<ol class="space-y-3">
			{#each query.data.data as event (event.uid)}<li>
					<Card class="gap-3 p-4">
						<p class="text-sm font-medium">{allergyLabel(event.operation)} · {event.actor_name}</p>
						<p class="text-xs text-muted-foreground">
							{encounterDate(event.recorded_at, timezone)} · {allergyBranchLabel(
								stores,
								event.branch_uid
							)}
						</p>
						{#if 'finding' in event.snapshot}<p class="text-sm">
								{assessmentLabels[event.snapshot.finding]}
							</p>
							{#if event.snapshot.information_source}<p class="text-sm break-words">
									Source: {event.snapshot.information_source}
								</p>{/if}
							{#if event.snapshot.notes}<p class="text-sm break-words whitespace-pre-wrap">
									{event.snapshot.notes}
								</p>{/if}
						{:else}
							{#if event.snapshot.reason}<p class="text-sm break-words whitespace-pre-wrap">
									Reason: {event.snapshot.reason}
								</p>{/if}
							<details class="text-sm">
								<summary class="cursor-pointer">View clinical changes</summary>
								<div class="mt-3 space-y-4">
									{#if event.snapshot.before}<section class="space-y-2">
											<h4 class="font-medium">Before</h4>
											<Content item={event.snapshot.before} />
										</section>{/if}
									<section class="space-y-2">
										<h4 class="font-medium">After</h4>
										<Content item={event.snapshot.after} />
									</section>
								</div>
							</details>
						{/if}
					</Card>
				</li>{/each}
		</ol>
		{#if total > 10}<div class="flex items-center justify-between gap-2">
				<Button
					variant="secondary"
					disabled={!offset || query.isFetching}
					onclick={() => (offset -= 10)}>Previous</Button
				><span class="text-xs">{offset + 1}–{Math.min(offset + 10, total)} of {total}</span><Button
					variant="secondary"
					disabled={offset + 10 >= total || query.isFetching}
					onclick={() => (offset += 10)}>Next</Button
				>
			</div>{/if}
	{/if}
</div>
