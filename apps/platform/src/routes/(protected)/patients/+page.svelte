<script lang="ts">
	import { resolve } from '$app/paths';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import ClipboardList from '@lucide/svelte/icons/clipboard-list';
	import { stores } from '$lib/store/index.svelte';
	import { canReadCorrections } from '$lib/utils/identity-corrections';
</script>

<svelte:head><title>Patients · Cariva</title></svelte:head>
<div class="space-y-5">
	<div>
		<Heading>Patients</Heading><Paragraph size="sm" muted>Platform patient directory.</Paragraph>
	</div>
	<EmptyState
		title="Patient directory is not available yet"
		description="This area will provide the platform-wide patient list."
	>
		{#snippet actions()}{#if canReadCorrections(stores)}<Button
					variant="secondary"
					href={resolve('/(protected)/patients/requests')}
					><ClipboardList class="size-3" aria-hidden="true" />View requests</Button
				>{/if}{/snippet}
	</EmptyState>
</div>
