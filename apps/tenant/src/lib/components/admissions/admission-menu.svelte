<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import * as DropdownMenu from '@cariva/ui/components/ui/dropdown-menu/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import {
		admissionPatient,
		admissionSession,
		canActOnAdmission,
		canChangeAttending
	} from '$lib/utils/admissions';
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
	const canChange = $derived(canChangeAttending(stores, scope, item));
	function open(name: AppModals.DISCHARGE_MODAL | AppModals.ATTENDING_MODAL, allowed: boolean) {
		if (allowed)
			stores.AppStore.toggleModals({
				name,
				open: true,
				context: { ...scope, timezone, session: admissionSession(stores), item }
			});
	}
</script>

{#if canDischarge || canChange}<DropdownMenu.Root>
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
			{#if canChange}<DropdownMenu.Item onSelect={() => open(AppModals.ATTENDING_MODAL, canChange)}
					>Change attending doctor</DropdownMenu.Item
				>{/if}
			{#if canDischarge}<DropdownMenu.Item
					variant="destructive"
					onSelect={() => open(AppModals.DISCHARGE_MODAL, canDischarge)}
					>Discharge patient</DropdownMenu.Item
				>{/if}
		</DropdownMenu.Content>
	</DropdownMenu.Root>{/if}
