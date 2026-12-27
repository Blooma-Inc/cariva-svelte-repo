<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useFetchFacilityOverview } from '$lib/hooks/facility/use-fetch-facility-overview';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { wardRule } from '$lib/utils/beds';
	let {
		branchUid,
		wardUid,
		patient,
		children
	}: { branchUid: string; wardUid: string; patient: string; children: Snippet } = $props();
	const overview = useFetchFacilityOverview(
		() => branchUid,
		() => stores.PermissionStore.canAll([PERMISSIONS.WARDS_READ, PERMISSIONS.BEDS_READ])
	);
	const ward = $derived(overview.data?.wards.find((item) => item.uid === wardUid));
</script>

<div role="alert" class="space-y-4 rounded-xl border border-destructive p-4">
	<p class="font-semibold">{wardRule(ward)}</p>
	<p>
		The record for {patient} does not match this rule. Nothing was saved. You can still use this bed if
		you give a reason.
	</p>
	{@render children()}
</div>
