<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Input } from '@cariva/ui/components/ui/input/index.js';
	import { Tabs, TabsList, TabsTrigger } from '@cariva/ui/components/ui/tabs/index.js';
	import { useAllergies } from '$lib/hooks/allergies/use-allergies';
	import {
		canReadAllergies,
		canWriteAllergies,
		allergySession,
		allergyBranchLabel
	} from '$lib/utils/allergies';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import Content from './allergy-content.svelte';
	import Summary from './summary.svelte';
	import EventHistory from './event-history.svelte';
	let {
		scope,
		encounter,
		writable = false,
		timezone = 'UTC',
		onReadState
	}: {
		scope: AllergyScope;
		encounter?: Omit<AllergyContext, 'mode' | 'item'>;
		writable?: boolean;
		timezone?: string;
		onReadState?: (state: { ready: boolean; revision: number | null }) => void;
	} = $props();
	let view = $state('current'),
		search = $state(''),
		offset = $state(0),
		historyUid = $state('');
	const query = useAllergies(
		() => scope,
		() => ({ limit: 10, offset, view, ...(search.trim() ? { q: search.trim() } : {}) }),
		() => view !== 'reviews'
	);
	const readState = $derived({ data: query.data, fetching: query.isFetching, error: query.error });
	$effect(() =>
		onReadState?.({
			ready:
				canReadAllergies(stores, scope) &&
				view === 'current' &&
				!search.trim() &&
				!!readState.data &&
				!readState.fetching &&
				!readState.error,
			revision: readState.data?.data.summary.list_revision ?? null
		})
	);
	const total = $derived(query.data?.meta?.total ?? 0);
	const allowed = $derived(canReadAllergies(stores, scope));
	$effect(() => {
		if (query.isSuccess && offset >= total && offset)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
	function open(mode: AllergyOperation, item: AllergyItem | undefined = undefined) {
		if (
			!encounter ||
			!writable ||
			!canWriteAllergies(stores, encounter, mode) ||
			item?.verification_status === 'entered-in-error'
		)
			return;
		const next = {
			...encounter,
			session: allergySession(stores),
			mode,
			...(item ? { item: $state.snapshot(item) } : {})
		};
		stores.AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		stores.AppStore.toggleModals({ name: AppModals.ALLERGY_MODAL, open: true, context: next });
	}
</script>

<div class="space-y-4">
	<h2 class="text-base font-semibold">Allergies and intolerances</h2>
	<p class="text-sm text-muted-foreground">
		Patient history across this organization’s branches. Times shown in {timezone}.
	</p>
	{#if !encounter}<Summary {scope} {timezone} />{/if}
	{#if allowed}
		{#if encounter}<div class="flex flex-wrap gap-2">
				{#if writable && canWriteAllergies(stores, encounter, 'create')}<Button
						onclick={() => open('create')}>Record risk</Button
					>{/if}
				{#if writable && canWriteAllergies(stores, encounter, 'review')}<Button
						variant="secondary"
						onclick={() => open('review')}>Review allergy list</Button
					>{/if}
				{#if !writable}<p class="text-sm text-muted-foreground">
						This encounter is read-only. New changes require an open encounter.
					</p>{/if}
			</div>
			<EventHistory {scope} kind="reviews" encounterUid={encounter.encounterUid} {timezone} />
		{/if}
		<Tabs
			value={view}
			onValueChange={(value) => {
				view = value;
				offset = 0;
				historyUid = '';
			}}
			><TabsList
				class="max-w-full justify-start overflow-x-auto [&>[data-slot=tabs-trigger]]:flex-none"
				><TabsTrigger value="current">Current risks</TabsTrigger><TabsTrigger value="history"
					>Past and corrected</TabsTrigger
				><TabsTrigger value="reviews">Reviews</TabsTrigger></TabsList
			></Tabs
		>
		{#if view === 'reviews'}<EventHistory {scope} kind="reviews" {timezone} />
		{:else}
			<Input
				aria-label="Search substances"
				placeholder="Search substances"
				type="search"
				value={search}
				onkeydown={(event) => {
					if (event.key === 'Enter') event.preventDefault();
				}}
				oninput={(event) => {
					search = event.currentTarget.value;
					offset = 0;
					historyUid = '';
				}}
			/>
			{#if query.isPending}<div class="space-y-3" aria-label="Loading allergy records">
					{#each [1, 2] as i (i)}<Card class="gap-3 p-4"
							><Skeleton class="h-5 w-40" /><Skeleton class="h-5 w-60" /><Skeleton
								class="h-14 w-full"
							/></Card
						>{/each}
				</div>
			{:else if query.isError}<EmptyState
					compact
					kind="error"
					title="Couldn’t load allergy records"
					description={parseError(query.error)}
					onAction={() => {
						void query.refetch();
					}}
				/>
			{:else if !query.data?.data.items.length}<EmptyState
					compact
					kind={search ? 'no-results' : 'empty'}
					title={search
						? 'No matching substances'
						: view === 'history'
							? 'No past or corrected entries'
							: 'No current risks recorded'}
					description="An empty list does not establish no known allergies. Check the assessment above."
					actionLabel={search
						? 'Clear search'
						: encounter && writable && canWriteAllergies(stores, encounter, 'create')
							? 'Record risk'
							: undefined}
					onAction={search
						? () => {
								search = '';
								offset = 0;
							}
						: encounter && writable && canWriteAllergies(stores, encounter, 'create')
							? () => open('create')
							: undefined}
				/>
			{:else}<ol class="space-y-3" aria-label="Patient allergy records">
					{#each query.data.data.items as item (item.uid)}<li>
							<Card class="gap-3 p-4">
								<Content {item} />
								<p class="text-xs text-muted-foreground">
									Source: {allergyBranchLabel(stores, item.source_branch_uid)} · Recorded by {item.recorder_name}
									· {encounterDate(item.recorded_at, timezone)}
								</p>
								<p class="text-xs text-muted-foreground">
									Last updated by {item.updated_by_name} · {encounterDate(
										item.updated_at,
										timezone
									)}
								</p>
								{#if item.entered_in_error_reason}<p
										class="text-sm break-words whitespace-pre-wrap"
									>
										Correction: {item.entered_in_error_reason}
									</p>{/if}
								<div class="flex flex-wrap gap-2">
									<Button
										variant="outline"
										onclick={() => (historyUid = historyUid === item.uid ? '' : item.uid)}
										>{historyUid === item.uid ? 'Hide changes' : 'View changes'}</Button
									>
									{#if encounter && writable && item.verification_status !== 'entered-in-error'}
										{#if canWriteAllergies(stores, encounter, 'update')}<Button
												variant="secondary"
												onclick={() => open('update', item)}>Edit risk</Button
											><Button variant="destructive" onclick={() => open('entered_in_error', item)}
												>Mark entered in error</Button
											>{/if}
									{/if}
								</div>
								{#if historyUid === item.uid}<EventHistory
										{scope}
										kind="history"
										uid={item.uid}
										{timezone}
									/>{/if}
							</Card>
						</li>{/each}
				</ol>
				{#if total > 10}<div class="flex items-center justify-between gap-2">
						<Button
							variant="secondary"
							disabled={!offset || query.isFetching}
							onclick={() => (offset -= 10)}>Previous</Button
						><span class="text-xs">{offset + 1}–{Math.min(offset + 10, total)} of {total}</span
						><Button
							variant="secondary"
							disabled={offset + 10 >= total || query.isFetching}
							onclick={() => (offset += 10)}>Next</Button
						>
					</div>{/if}
			{/if}
		{/if}
	{:else}<EmptyState
			compact
			title="Allergy access unavailable"
			description="Your permission or session changed."
		/>{/if}
</div>
