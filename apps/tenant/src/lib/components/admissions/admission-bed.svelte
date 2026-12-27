<script lang="ts">
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import BedIcon from '@lucide/svelte/icons/bed';
	import { admissionBed } from '$lib/utils/admissions';
	let { item }: { item: AdmissionItem } = $props();
</script>

{#if item.current_bed}{admissionBed(item)}
{:else if item.status === 'admitted'}<Badge variant="secondary" class="bg-amber-100 text-amber-900"
		><BedIcon aria-hidden="true" />Waiting for a bed</Badge
	>
{:else}No bed now{/if}
