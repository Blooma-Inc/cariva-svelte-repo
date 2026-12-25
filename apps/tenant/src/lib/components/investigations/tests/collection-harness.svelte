<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import Collection from '../collection.svelte';
	let { client, scope }: { client: QueryClient; scope: InvestigationCollectionScope } = $props();
</script>

<QueryClientProvider {client}><Collection {scope} /></QueryClientProvider>
