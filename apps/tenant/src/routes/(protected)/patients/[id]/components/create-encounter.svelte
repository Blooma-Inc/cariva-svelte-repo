<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';

	let {
		patientUid,
		branchUid,
		branchName,
		label = 'Create encounter',
		variant = 'default',
		onOpen
	}: {
		patientUid: string;
		branchUid?: string;
		branchName?: string;
		label?: string;
		variant?: 'default' | 'info';
		onOpen?: () => void;
	} = $props();
	const allowed = $derived(stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE));

	function openModal() {
		if (!allowed) return;
		onOpen?.();
		stores.AppStore.toggleModals({
			name: AppModals.ENCOUNTER_FORM_MODAL,
			open: true,
			patient_uid: patientUid,
			branch_uid: branchUid,
			branch_name: branchName
		});
	}
</script>

{#if allowed}<Button {variant} onclick={openModal}><PlusIcon class="size-3" />{label}</Button>{/if}
