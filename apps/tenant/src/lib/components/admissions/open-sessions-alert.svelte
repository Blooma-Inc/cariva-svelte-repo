<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	let { item, onOpen }: { item: AdmissionItem; onOpen?: (encounter: string) => void } = $props();
	const sessions = useEncounterRead<EncounterItem[]>(
		() => item.branch_uid,
		'list',
		() => ({
			part_of_encounter_uid: item.encounter_uid,
			status: 'in_progress',
			limit: 20,
			offset: 0
		}),
		() => '',
		() => !!onOpen
	);
</script>

<div role="alert" class="space-y-3 rounded-xl border border-destructive p-4">
	<p class="font-semibold">The patient was not discharged</p>
	<p>This stay has an open care session. Complete or discontinue it, then try again.</p>
	{#if onOpen}
		{#if sessions.isPending}<Skeleton class="h-9 w-full" />
		{:else if sessions.isError}<Button
				type="button"
				variant="outline"
				onclick={() => void sessions.refetch()}>Load the open sessions again</Button
			>
		{:else}<div class="flex flex-wrap gap-2">
				{#each sessions.data.data as session (session.uid)}<Button
						type="button"
						variant="outline"
						onclick={() => onOpen(session.uid)}>Open {session.encounter_no}</Button
					>{/each}
			</div>{/if}
	{/if}
</div>
