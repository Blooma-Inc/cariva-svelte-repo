<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { usePrescriptions } from '$lib/hooks/prescriptions/use-prescriptions';
	import { canAccessPrescriptions, prescriptionSession } from '$lib/utils/prescriptions';
	import { parseError } from '$lib/utils/errorHandler';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import Content from './prescription-content.svelte';
	let { context }: { context: PrescriptionContext } = $props();
	let offset = $state(0);
	const query = usePrescriptions(
		() => context,
		() => ({ limit: 10, offset })
	);
	const total = $derived(query.data?.meta?.total ?? 0);
	const allowed = $derived(canAccessPrescriptions(stores, context));
	const canCreate = $derived(
		canAccessPrescriptions(stores, context, 'create') &&
			query.data?.data.eligibility.can_create === true &&
			!query.isFetching &&
			!query.isError &&
			!!context.timezone
	);
	$effect(() => {
		if (query.isSuccess && offset && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
	function open(mode: 'view' | 'create', item: PrescriptionItem | undefined = undefined) {
		if (!allowed || (mode === 'create' && !canCreate)) return;
		stores.AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		stores.AppStore.toggleModals({
			name: AppModals.PRESCRIPTION_MODAL,
			open: true,
			context: {
				...context,
				mode,
				item: item ? $state.snapshot(item) : undefined,
				session: prescriptionSession(stores)
			}
		});
	}
</script>

{#if !allowed}<EmptyState
		compact
		title="Prescription access unavailable"
		description="Your permission or session changed."
	/>
{:else}
	<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
		<h3 class="font-semibold">Encounter prescriptions</h3>
		{#if canCreate}<Button onclick={() => open('create')}>Prescribe medication</Button>{/if}
	</div>
	{#if query.isPending}<div class="space-y-3" aria-label="Loading prescriptions">
			{#each [0, 1, 2] as row (row)}<Card class="gap-3 p-4"
					><Skeleton class="h-5 w-48" /><Skeleton class="h-5 w-24" /><Skeleton
						class="h-12 w-full"
					/><Skeleton class="h-9 w-28" /></Card
				>{/each}
		</div>
	{:else if query.isError}<EmptyState
			compact
			kind="error"
			title="Couldn’t load prescriptions"
			description={parseError(query.error)}
			onAction={() => {
				void query.refetch();
			}}
		/>
	{:else}
		{#if query.data?.data.eligibility.reason}<p class="mb-4 text-sm text-muted-foreground">
				{snakeCaseToSentenceCase(query.data.data.eligibility.reason)}
			</p>{/if}
		{#if !query.data?.data.items.length}<EmptyState
				compact
				title="No prescriptions recorded"
				description="Orders prescribed during this encounter will appear here."
			/>
		{:else}<ol class="space-y-3" aria-label="Encounter prescriptions">
				{#each query.data.data.items as item (item.uid)}<li>
						<Card class="gap-3 p-4"
							><Content {item} timezone={context.timezone} /><Button
								variant="secondary"
								class="w-fit"
								onclick={() => open('view', item)}>View prescription</Button
							></Card
						>
					</li>{/each}
			</ol>{/if}
		{#if total > 10}<div class="flex items-center justify-between gap-2 pt-3">
				<Button
					variant="secondary"
					disabled={!offset || query.isFetching}
					onclick={() => (offset -= 10)}>Previous</Button
				><span class="text-xs text-muted-foreground"
					>{offset + 1}–{Math.min(offset + 10, total)} of {total}</span
				><Button
					variant="secondary"
					disabled={offset + 10 >= total || query.isFetching}
					onclick={() => (offset += 10)}>Next</Button
				>
			</div>{/if}
	{/if}
{/if}
