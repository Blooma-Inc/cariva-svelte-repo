<script lang="ts" module>
	interface WardBedsProps {
		branchUid: string;
		branchName: string;
		timezone: string;
		ward: WardOverview;
	}
</script>

<script lang="ts">
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { useFetchFacilityBeds } from '$lib/hooks/facility/use-fetch-facility-beds';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { admissionSession, canAccessAdmissions } from '$lib/utils/admissions';
	import { bedState, sortBeds, type BedState } from '$lib/utils/beds';
	import BedTile from '$lib/components/beds/bed-tile.svelte';
	import { parseError } from '$lib/utils/errorHandler';
	import EmptyData from '$lib/components/empty-data.svelte';
	import ErrorState from '$lib/components/error-state.svelte';

	let { branchUid, branchName, timezone, ward }: WardBedsProps = $props();
	const query = useFetchFacilityBeds(
		() => branchUid,
		() => ward.uid
	);
	const beds = $derived(sortBeds(query.data?.pages.flatMap((page) => page.data) ?? []));
	const scope = $derived({
		tenantUid: stores.AppStore.currentTenant.uid ?? '',
		branchUid
	});
	const canSeePatients = $derived(canAccessAdmissions(stores, scope));
	const canAssign = $derived(canSeePatients && canAccessAdmissions(stores, scope, 'bed'));
	const canReady = $derived(canAccessAdmissions(stores, scope, 'ready'));
	const modes = $derived<Partial<Record<BedState, 'view' | 'assign' | 'ready'>>>({
		...(canSeePatients && { occupied: 'view' }),
		...(canAssign && { available: 'assign' }),
		...(canReady && { cleaning: 'ready' })
	});
	function opener(bed: BedItem) {
		const mode = modes[bedState(bed, ward.is_active)];
		if (!mode) return undefined;
		return () =>
			stores.AppStore.toggleModals({
				name: AppModals.BED_MODAL,
				open: true,
				context: {
					...scope,
					mode,
					bed,
					branchName,
					timezone,
					session: admissionSession(stores)
				}
			});
	}
</script>

<div class="flex min-w-0 flex-col gap-3">
	{#if !ward.is_active}
		<Paragraph size="sm">New assignments are unavailable until this ward is reactivated.</Paragraph>
	{/if}
	{#if query.status === 'pending'}
		<div
			role="status"
			aria-label="Loading beds"
			class="grid grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))] gap-2"
		>
			{#each [1, 2, 3, 4, 5, 6] as tile (tile)}<Skeleton class="h-14 w-full" />{/each}
		</div>
	{:else if !query.data && query.status === 'error'}
		<ErrorState
			title="Failed to load beds"
			description={parseError(query.error)}
			onretry={query.refetch}
		/>
	{:else if beds.length}
		<ul
			aria-label={`Beds in ${ward.name}`}
			class="grid grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))] gap-2"
		>
			{#each beds as bed (bed.uid)}<li>
					<BedTile {bed} wardActive={ward.is_active} onOpen={opener(bed)} />
				</li>{/each}
		</ul>
	{:else}
		<EmptyData
			compact
			title="No beds in this ward"
			description="Beds will appear here once they are created."
		/>
	{/if}
	{#if query.data && query.status === 'error'}
		<Paragraph size="sm">{parseError(query.error)}</Paragraph>
	{/if}
	{#if query.hasNextPage}
		<Button
			variant="outline"
			class="w-fit"
			aria-label={`Load more beds in ${ward.name}`}
			disabled={query.isFetching}
			onclick={() => query.fetchNextPage()}
		>
			{query.isFetchingNextPage ? 'Loading beds…' : 'Load more beds'}
		</Button>
	{:else if query.data && query.status === 'error'}
		<Button variant="outline" class="w-fit" onclick={() => query.refetch()}>Retry beds</Button>
	{/if}
</div>
