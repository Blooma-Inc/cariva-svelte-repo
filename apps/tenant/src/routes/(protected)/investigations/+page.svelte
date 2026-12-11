<script lang="ts">
	import { stores } from '$lib/store/index.svelte';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import { canReadInvestigationWorklist } from '$lib/utils/investigations';
	import Collection from '$lib/components/investigations/collection.svelte';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	const branch = $derived(encounterBranch(stores));
</script>

<svelte:head><title>Clinical follow-up · Cariva</title></svelte:head>
<div class="space-y-4">
	<h1 class="text-xl font-semibold">Clinical follow-up</h1>
	<p class="text-sm text-muted-foreground">
		Pending investigations and results requiring attention, including closed encounters. Critical
		labels do not confirm notification, escalation or patient contact.
	</p>
	{#if branch && canReadInvestigationWorklist(stores)}{#key `${stores.AppStore.currentTenant.uid}:${branch.branch_uid}`}<Collection
				scope={{
					kind: 'worklist',
					tenantUid: stores.AppStore.currentTenant.uid ?? '',
					branchUid: branch.branch_uid
				}}
			/>{/key}
	{:else}<EmptyState
			title="Clinical follow-up unavailable"
			description="An active clinical role, branch assignment and patient/investigation read permissions are required."
		/>{/if}
</div>
