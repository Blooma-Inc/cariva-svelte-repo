<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { canReadEncounters } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let { branchUid, appointmentUid }: { branchUid: string; appointmentUid: string } = $props();
	let offset = $state(0);
	const query = useEncounterRead<EncounterItem[]>(
		() => branchUid,
		'list',
		() => ({ appointment_uid: appointmentUid, limit: 10, offset })
	);
	function open(uid: string) {
		if (!canReadEncounters(stores, branchUid)) return;
		stores.AppStore.toggleModals({ name: AppModals.APPOINTMENT_DETAILS_MODAL, open: false });
		stores.AppStore.toggleModals({
			name: AppModals.ENCOUNTER_DETAILS_MODAL,
			open: true,
			branch_uid: branchUid,
			encounter_uid: uid
		});
	}
</script>

<section class="space-y-3" aria-label="Linked encounters">
	<h4 class="text-sm font-medium">Linked encounters</h4>
	{#if query.isPending}<Skeleton class="h-10 w-full" />
	{:else if query.isError}<EmptyState
			compact
			kind="error"
			title="Couldn’t load linked encounters"
			description={parseError(query.error)}
			onAction={() => {
				void query.refetch();
			}}
		/>
	{:else if !query.data?.data.length}<EmptyState
			compact
			title="No linked encounters"
			description="No encounters are linked to this appointment."
		/>
	{:else}{#each query.data.data as item (item.uid)}<Button
				variant="secondary"
				onclick={() => open(item.uid)}>View encounter {item.encounter_no}</Button
			>{/each}
		{#if query.data.meta.total > 10}<div class="flex gap-2">
				<Button
					variant="secondary"
					disabled={offset === 0 || query.isFetching}
					onclick={() => (offset -= 10)}>Previous</Button
				><Button
					variant="secondary"
					disabled={offset + 10 >= query.data.meta.total || query.isFetching}
					onclick={() => (offset += 10)}>Next</Button
				>
			</div>{/if}{/if}
</section>
