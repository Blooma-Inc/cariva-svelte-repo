<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { admissionPatient, admissionSession, canPlacePatient } from '$lib/utils/admissions';
	let {
		item,
		timezone,
		size = 'sm',
		class: className = ''
	}: { item: AdmissionItem; timezone: string; size?: 'sm' | 'lg'; class?: string } = $props();
	const scope = $derived({ tenantUid: item.tenant_uid, branchUid: item.branch_uid });
	const canAssign = $derived(!item.current_bed && canPlacePatient(stores, scope, item));
	function assign() {
		if (canAssign)
			stores.AppStore.toggleModals({
				name: AppModals.BED_MODAL,
				open: true,
				context: { ...scope, mode: 'place', timezone, session: admissionSession(stores), item }
			});
	}
</script>

{#if canAssign}<Button
		{size}
		class={className}
		aria-label={`Assign bed for ${admissionPatient(item)}`}
		onclick={assign}>Assign bed</Button
	>{/if}
