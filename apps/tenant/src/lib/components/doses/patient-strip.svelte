<script lang="ts">
	import AllergyNames from './allergy-names.svelte';
	let {
		scope,
		patientUid,
		name,
		detail,
		place = '',
		known
	}: {
		scope: DoseScope;
		patientUid: string;
		name: string;
		detail: string;
		place?: string;
		known?: DoseItem['allergy_summary'];
	} = $props();
</script>

<section
	class="max-h-[35dvh] shrink-0 space-y-2 overflow-y-auto border-b bg-primary/5 p-4 sm:px-6"
	aria-label="Patient"
>
	<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
		<div>
			<p class="text-base font-semibold">{name}</p>
			<p class="text-muted-foreground">{detail}</p>
		</div>
		{#if place}<p class="font-semibold">{place}</p>{/if}
	</div>
	<AllergyNames {scope} {patientUid} {known} detailed />
</section>
