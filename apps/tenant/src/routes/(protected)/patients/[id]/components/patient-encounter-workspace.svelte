<script lang="ts">
	import Workspace from '$lib/components/encounters/encounter-workspace.svelte';
	import CreateEncounter from './create-encounter.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { encounterBranch, canReadEncounters } from '$lib/utils/encounter-workspace';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import AccessDenied from '$lib/components/access-denied.svelte';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	let { patientUid }: { patientUid: string } = $props();
	const branch = $derived(encounterBranch(stores));
</script>

{#if branch}{#key `${stores.AppStore.currentTenant.uid}:${branch.branch_uid}:${patientUid}`}
		{#if canReadEncounters(stores, branch.branch_uid)}<Workspace
				branchUid={branch.branch_uid}
				{patientUid}
			/>
		{:else if stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE)}<CreateEncounter
				{patientUid}
				branchUid={branch.branch_uid}
				branchName={branch.branch_name}
			/>
		{:else}<AccessDenied resource="encounters" />{/if}
	{/key}{:else}<EmptyState
		title="No branch context"
		description="Sign in with an active branch assignment to view or create encounters."
	/>{/if}
