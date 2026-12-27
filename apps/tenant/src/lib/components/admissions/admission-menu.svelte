<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import * as DropdownMenu from '@cariva/ui/components/ui/dropdown-menu/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { admissionPatient, admissionSession, canActOnAdmission } from '$lib/utils/admissions';
	let {
		item,
		timezone,
		size = 'icon-sm',
		class: className = ''
	}: {
		item: AdmissionItem;
		timezone: string;
		size?: 'icon-sm' | 'icon-lg';
		class?: string;
	} = $props();
	const scope = $derived({ tenantUid: item.tenant_uid, branchUid: item.branch_uid });
	const canDischarge = $derived(canActOnAdmission(stores, scope, item, 'discharge'));
	function discharge() {
		if (canDischarge)
			stores.AppStore.toggleModals({
				name: AppModals.DISCHARGE_MODAL,
				open: true,
				context: { ...scope, timezone, session: admissionSession(stores), item }
			});
	}
</script>

{#if canDischarge}<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}<Button
					{...props}
					variant="ghost"
					{size}
					class={className}
					aria-label={`More actions for ${admissionPatient(item)}`}
					><Ellipsis aria-hidden="true" /></Button
				>{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" class="w-fit">
			<DropdownMenu.Item variant="destructive" onSelect={discharge}
				>Discharge patient</DropdownMenu.Item
			>
		</DropdownMenu.Content>
	</DropdownMenu.Root>{/if}
