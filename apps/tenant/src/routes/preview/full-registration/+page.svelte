<script lang="ts">
	import FullDetails from '$routes/(protected)/patients/register/components/full-registration-details.svelte';
	import {
		blankFullRegistration,
		type RegistrationSupplements
	} from '$lib/utils/patient-supplements';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	let draft = $state(blankFullRegistration());
	let result = $state<RegistrationSupplements>();
	let visible = $state(true);
	function restart() {
		result = undefined;
		visible = true;
		draft = blankFullRegistration();
	}
</script>

<svelte:head><title>Full registration preview · Cariva</title></svelte:head>
<main class="min-h-screen bg-primary/5 p-4 sm:p-6">
	<div class="mx-auto max-w-6xl space-y-5">
		<p class="text-sm text-muted-foreground">
			Registration preview · fictional data · no records are created
		</p>
		<Card class="p-4 sm:p-6"
			><h1 class="text-xl font-semibold">Full registration</h1>
			<p class="text-sm text-muted-foreground">Amara Okafor · 15 Mar 1992 · Female</p>
			{#if result}<div class="space-y-4">
					<h2 class="text-lg font-semibold">Preview complete</h2>
					<p>The form data passed validation. No patient record was created.</p>
					<Button onclick={restart}>Start again</Button>
				</div>
			{:else if visible}<FullDetails
					bind:draft
					busy={false}
					onSave={async (value) => {
						result = value;
					}}
					onBack={() => (visible = false)}
				/>
			{:else}<p class="text-sm">
					Returned to the identity review. The entered details are retained.
				</p>
				<Button onclick={() => (visible = true)}>Continue registration</Button>{/if}
		</Card>
	</div>
</main>
