<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import RoundPage from '../../../../routes/(protected)/medication-round/+page.svelte';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}><RoundPage /></QueryClientProvider>
