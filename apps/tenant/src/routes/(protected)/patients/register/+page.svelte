<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import NewPatientForm from './components/new-patient-form.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { canQuickRegister, patientSession } from '$lib/utils/patient-registration';
</script>

<svelte:head><title>Full patient registration · Cariva</title></svelte:head>
<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
	<div>
		<Button variant="ghost" href={resolve('/(protected)/patients')}
			><ArrowLeft class="size-3" />Back to patients</Button
		>
	</div>
	{#if canQuickRegister(stores)}{#key patientSession(stores)}<NewPatientForm
				full
			/>{/key}{:else}<EmptyState
			title="Registration access restricted"
			description="Patient read, registry search, and registration permissions are required."
		/>{/if}
</div>
