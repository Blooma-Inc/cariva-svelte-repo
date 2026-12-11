<script lang="ts">
	import { stores } from '$lib/store/index.svelte';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import { canReadLaboratory } from '$lib/utils/investigations';
	import Collection from '$lib/components/investigations/collection.svelte';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	const branch = $derived(encounterBranch(stores));
</script>

<svelte:head><title>Laboratory · Cariva</title></svelte:head>
<div class="space-y-4">
	<h1 class="text-xl font-semibold">Laboratory</h1>
	<p class="text-sm text-muted-foreground">
		Process branch investigations, record specimens and manage reports. Pending work remains
		available after encounter closure.
	</p>
	{#if branch && canReadLaboratory(stores)}{#key `${stores.AppStore.currentTenant.uid}:${branch.branch_uid}`}<Collection
				scope={{
					kind: 'laboratory',
					tenantUid: stores.AppStore.currentTenant.uid ?? '',
					branchUid: branch.branch_uid
				}}
			/>{/key}{:else}<EmptyState
			title="Laboratory access unavailable"
			description="An active laboratory role, source-branch assignment, and patient, investigation and laboratory read permissions are required."
		/>{/if}
</div>
