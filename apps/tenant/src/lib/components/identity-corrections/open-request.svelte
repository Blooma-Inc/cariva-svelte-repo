<script lang="ts">
	import Eye from '@lucide/svelte/icons/eye';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { canReadCorrections } from '$lib/utils/identity-corrections';
	let {
		record,
		allowed = true
	}: { record: Pick<IdentityCorrection, 'uid' | 'patient_uid'>; allowed?: boolean } = $props();
</script>

{#if allowed && canReadCorrections(stores)}<Button
		variant="secondary"
		size="sm"
		onclick={() => {
			if (allowed && canReadCorrections(stores))
				stores.AppStore.toggleModals({
					name: AppModals.IDENTITY_CORRECTION_MODAL,
					open: true,
					request_uid: record.uid,
					patient_uid: record.patient_uid
				});
		}}><Eye class="size-3" aria-hidden="true" />View request</Button
	>{/if}
