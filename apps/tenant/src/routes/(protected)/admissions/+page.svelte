<script lang="ts">
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import { canAccessAdmissions } from '$lib/utils/admissions';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import AccessDenied from '$lib/components/access-denied.svelte';
	import AdmissionsWorkspace from '$lib/components/admissions/admissions-workspace.svelte';
	const branch = $derived(encounterBranch(stores));
	const tenantUid = $derived(stores.AppStore.currentTenant.uid ?? '');
</script>

<svelte:head><title>Admissions · Cariva</title></svelte:head>
{#if !stores.PermissionStore.can(PERMISSIONS.ADMISSIONS_READ)}<AccessDenied resource="admissions" />
{:else if branch && canAccessAdmissions( stores, { tenantUid, branchUid: branch.branch_uid } )}{#key `${tenantUid}:${branch.branch_uid}`}<AdmissionsWorkspace
			context={branch}
		/>{/key}
{:else}<EmptyState
		title="No branch assigned"
		description="Ask your administrator to assign you to an active branch to see its admissions."
	/>{/if}
