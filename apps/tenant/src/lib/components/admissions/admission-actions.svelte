<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { admissionPatient } from '$lib/utils/admissions';
	import AdmissionAssign from './admission-assign.svelte';
	import AdmissionMenu from './admission-menu.svelte';
	let {
		item,
		timezone,
		onOpen
	}: { item: AdmissionItem; timezone: string; onOpen?: (item: AdmissionItem) => void } = $props();
</script>

<div class="flex justify-end gap-2">
	<AdmissionAssign {item} {timezone} />
	{#if onOpen}<Button
			size="sm"
			variant="outline"
			aria-label={`Open stay for ${admissionPatient(item)}`}
			onclick={() => onOpen(item)}>Open stay</Button
		>{/if}
	<AdmissionMenu {item} {timezone} />
</div>
