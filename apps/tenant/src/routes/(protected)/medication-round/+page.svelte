<script lang="ts">
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { roundPermissions } from '$lib/configs/permissions';
	import { canReadRound } from '$lib/utils/doses';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import AccessDenied from '$lib/components/access-denied.svelte';
	import RoundWorkspace from '$lib/components/doses/round-workspace.svelte';
	const branch = $derived(encounterBranch(stores));
	const tenantUid = $derived(stores.AppStore.currentTenant.uid ?? '');
</script>

<svelte:head><title>Medication round · Cariva</title></svelte:head>
{#if !stores.PermissionStore.canAll(roundPermissions)}<AccessDenied
		resource="the medication round"
	/>
{:else if branch?.timezone && canReadRound( stores, { tenantUid, branchUid: branch.branch_uid } )}{#key `${tenantUid}:${branch.branch_uid}`}<RoundWorkspace
			context={branch}
		/>{/key}
{:else}<EmptyState
		title="No branch assigned"
		description="Ask your administrator to assign you to a branch before starting a round."
	/>{/if}
