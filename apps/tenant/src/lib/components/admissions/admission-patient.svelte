<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { admissionPatient } from '$lib/utils/admissions';
	let { item, class: className = '' }: { item: AdmissionItem; class?: string } = $props();
</script>

<div class="min-w-0">
	{#if stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ)}<Button
			variant="link"
			class={`h-auto max-w-full justify-start p-0 text-left font-semibold whitespace-normal ${className}`}
			href={resolve('/(protected)/patients/[id]', { id: item.patient_uid })}
			>{admissionPatient(item)}</Button
		>
	{:else}<p class={`font-semibold ${className}`}>{admissionPatient(item)}</p>{/if}
	<p class="text-xs text-muted-foreground">
		{item.patient?.patient_no ?? 'Patient number unavailable'}
	</p>
</div>
