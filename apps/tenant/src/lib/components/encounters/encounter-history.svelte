<script lang="ts">
	import { untrack } from 'svelte';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { encounterDate, encounterStatuses } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		branchUid,
		encounterUid,
		timezone,
		kind
	}: {
		branchUid: string;
		encounterUid: string;
		timezone: string;
		kind: 'history' | 'practitioner-history';
	} = $props();
	let offset = $state(0);
	const query = useEncounterRead<(EncounterHistoryItem | EncounterPractitionerHistoryItem)[]>(
		() => branchUid,
		untrack(() => kind),
		() => ({ limit: 10, offset }),
		() => encounterUid
	);
</script>

{#if query.isPending}<div class="space-y-3" aria-label="Loading encounter history">
		<Skeleton class="h-24 w-full" /><Skeleton class="h-24 w-full" />
	</div>
{:else if query.isError}<EmptyState
		compact
		kind="error"
		title="Couldn’t load history"
		description={parseError(query.error)}
		onAction={() => {
			void query.refetch();
		}}
	/>
{:else if !query.data?.data.length}<EmptyState
		compact
		title="No history yet"
		description="Changes will appear here when they are recorded."
	/>
{:else}<ol class="space-y-3">
		{#each query.data.data as item (item.uid)}<li class="space-y-1 rounded-xl border p-4 text-sm">
				<p class="font-medium">
					{#if 'status' in item}{encounterStatuses[item.status as EncounterStatus] ??
							item.status}{:else}{item.previous_practitioner?.display_name ??
							'Unassigned or unavailable'} → {item.primary_practitioner?.display_name ??
							'Practitioner unavailable'}{/if}
				</p>
				<p>{item.changed_by?.display_name ?? 'Staff details unavailable'}</p>
				<p class="text-muted-foreground">{encounterDate(item.changed_at, timezone)}</p>
			</li>{/each}
	</ol>
	{#if query.data.meta.total > 10}<div class="flex items-center justify-between gap-2">
			<Button
				variant="secondary"
				disabled={offset === 0 || query.isFetching}
				onclick={() => (offset -= 10)}>Previous</Button
			><span class="text-sm text-muted-foreground"
				>{offset + 1}–{Math.min(offset + 10, query.data.meta.total)} of {query.data.meta
					.total}</span
			><Button
				variant="secondary"
				disabled={offset + 10 >= query.data.meta.total || query.isFetching}
				onclick={() => (offset += 10)}>Next</Button
			>
		</div>{/if}{/if}
