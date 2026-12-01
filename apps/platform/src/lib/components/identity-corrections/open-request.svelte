<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { canReadCorrections } from '$lib/utils/identity-corrections';
	let { record }: { record: IdentityCorrection } = $props();
</script>

{#if canReadCorrections(stores)}<Button
		variant="secondary"
		size="sm"
		onclick={() => {
			if (canReadCorrections(stores))
				stores.AppStore.toggleModals({
					name: AppModals.IDENTITY_CORRECTION_MODAL,
					open: true,
					request_uid: record.uid,
					patient_uid: ''
				});
		}}>View request</Button
	>{/if}
