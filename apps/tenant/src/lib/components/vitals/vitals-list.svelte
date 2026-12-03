<script lang="ts">
	import VitalsReadingCard from './vitals-reading-card.svelte';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useVitalsRead } from '$lib/hooks/vitals/use-vitals';
	import { stores } from '$lib/store/index.svelte';
	import { canAccessVitals } from '$lib/utils/vitals';
	import { parseError } from '$lib/utils/errorHandler';
	import { vitalFields } from '$lib/validators/vitals';
	let {
		scope,
		timezone,
		onRecord
	}: {
		scope: VitalsScope;
		timezone: string;
		onRecord?: () => void;
	} = $props();
	let offset = $state(0);
	const query = useVitalsRead(
		() => scope,
		'list',
		() => ({ limit: 10, offset })
	);
	const allowed = $derived(canAccessVitals(stores, scope, 'read'));
	const total = $derived(query.data?.meta?.total ?? 0);
	$effect(() => {
		if (query.isSuccess && offset > 0 && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
</script>

{#if !allowed}
	<EmptyState
		compact
		title="Vitals access unavailable"
		description="Your access or branch session changed."
	/>
{:else if query.isPending}
	<div class="space-y-4" aria-label="Loading vitals">
		{#each [0, 1] as row (row)}
			<Card class="gap-4 p-4">
				<Skeleton class="h-5 w-48" /><Skeleton class="h-4 w-36" />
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
		title="Couldn’t load vitals"
		description={parseError(query.error)}
		onAction={() => {
			void query.refetch();
		}}
	/>
{:else if !query.data?.data.length}
	<EmptyState
		compact
		title="No vitals recorded"
		description="Measurements recorded during this encounter will appear here."
		actionLabel={onRecord ? 'Record vitals' : undefined}
		onAction={onRecord}
	/>
{:else}
	<ol class="space-y-4" aria-label="Vitals readings">
		{#each query.data.data as item (item.uid)}
			<li>
				<VitalsReadingCard {item} {timezone} />
			</li>
		{/each}
	</ol>
	{#if total > 10}<div class="flex items-center justify-between gap-2 pt-3">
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
