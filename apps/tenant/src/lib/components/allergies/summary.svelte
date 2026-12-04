<script lang="ts">
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { useAllergies } from '$lib/hooks/allergies/use-allergies';
	import { canReadAllergies, assessmentLabels } from '$lib/utils/allergies';
	import { stores } from '$lib/store/index.svelte';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		scope,
		timezone = 'UTC',
		onView
	}: { scope: AllergyScope; timezone?: string; onView?: () => void } = $props();
	const query = useAllergies(
		() => scope,
		() => ({ limit: 3, offset: 0 })
	);
	const summary = $derived(query.data?.data.summary);
</script>

{#if canReadAllergies(stores, scope)}
	<Card class="gap-2 p-4" aria-label="Allergy summary">
		<h3 class="text-sm font-semibold">Allergies and intolerances</h3>
		{#if query.isPending}<div class="space-y-2" aria-label="Loading allergy summary">
				<Skeleton class="h-5 w-40" /><Skeleton class="h-4 w-full" />
			</div>
		{:else if query.isError}<EmptyState
				compact
				kind="error"
				title="Allergy information unavailable"
				description={parseError(query.error)}
				onAction={() => {
					void query.refetch();
				}}
			/>
		{:else if summary}
			<div class="flex flex-wrap gap-2">
				<Badge variant={summary.active_risk_count ? 'warning' : 'secondary'}
					>{assessmentLabels[summary.assessment_state]}</Badge
				>
				{#if summary.high_criticality_count}<Badge variant="destructive"
						>{summary.high_criticality_count} high potential harm</Badge
					>{/if}
				{#if summary.unknown_criticality_count}<Badge variant="secondary"
						>{summary.unknown_criticality_count} potential harm unassessed</Badge
					>{/if}
			</div>
			{#if summary.active_risk_count}<p class="text-sm">
					{summary.active_risk_count} active risk{summary.active_risk_count === 1 ? '' : 's'} recorded.
				</p>{/if}
			{#if query.data?.data.items.length}<ul
					class="space-y-1 text-sm"
					aria-label="Current allergy risks"
				>
					{#each query.data.data.items as item (item.uid)}<li class="break-words">
							{item.substance}
						</li>{/each}
				</ul>
				{#if summary.active_risk_count > 3}<p class="text-xs text-muted-foreground">
						Showing the first three risks. Open the list for all entries.
					</p>{/if}
			{/if}
			{#if summary.last_review}<p class="text-xs text-muted-foreground">
					Last review by {summary.last_review.actor_name}, {encounterDate(
						summary.last_review.recorded_at,
						timezone
					)} · {summary.review_is_current ? 'Current list reviewed' : 'List changed since review'}
				</p>
			{:else}<p class="text-xs text-muted-foreground">No full-list review recorded.</p>{/if}
			{#if summary.assessment_state === 'not_assessed'}<p class="text-xs text-muted-foreground">
					This does not mean the patient has no allergies.
				</p>{/if}
			{#if onView}<Button variant="secondary" class="w-fit" onclick={onView}
					>View allergy list</Button
				>{/if}
		{/if}
	</Card>
{/if}
