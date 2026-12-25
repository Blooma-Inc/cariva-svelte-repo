<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import OrderModal from '../order-modal.svelte';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}><OrderModal /></QueryClientProvider>
