<script lang="ts">
	import { untrack } from 'svelte';
	import type { SuperForm } from 'sveltekit-superforms';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import AllergyNames from './allergy-names.svelte';
	let {
		form,
		scope,
		patientUid,
		loading,
		ready,
		locked,
		onView
	}: {
		form: SuperForm<DoseDraft>;
		scope: DoseScope;
		patientUid: string;
		loading: boolean;
		ready: boolean;
		locked: boolean;
		onView?: () => void;
	} = $props();
	const { form: data } = untrack(() => form);
</script>

<div class="space-y-3 rounded-xl border border-destructive p-4">
	<p class="flex items-center gap-2 font-semibold">
		<TriangleAlert class="size-4 text-destructive" aria-hidden="true" />Allergies changed after this
		order
	</p>
	<div class="space-y-1">
		<p class="text-muted-foreground">Now</p>
		{#if loading}<Skeleton class="h-5 w-40" />{/if}
		<div hidden={loading}><AllergyNames {scope} {patientUid} detailed /></div>
	</div>
	{#if onView}<Button type="button" variant="outline" onclick={onView}>View allergy list</Button
		>{/if}
	<FormField {form} name="allergies_checked"
		><CheckField
			label="I have checked these allergies against this medication."
			disabled={locked || !ready}
			bind:checked={$data.allergies_checked}
		/></FormField
	>
</div>
