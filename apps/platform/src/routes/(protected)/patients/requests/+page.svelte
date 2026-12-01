<script lang="ts">
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { canReadCorrections, correctionSession } from '$lib/utils/identity-corrections';
	import RequestList from '$lib/components/identity-corrections/request-list.svelte';
</script>

<svelte:head><title>Patient requests · Cariva</title></svelte:head>
<div class="space-y-5">
	<div>
		<Heading>Requests</Heading><Paragraph size="sm" muted
			>Review requests to correct shared patient identity across organisations.</Paragraph
		>
	</div>
	{#if canReadCorrections(stores)}{#key correctionSession(stores)}<RequestList
			/>{/key}{:else}<EmptyState
			title="Correction review access restricted"
			description="Platform correction review access is required."
		/>{/if}
</div>
