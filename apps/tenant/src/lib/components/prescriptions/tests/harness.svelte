<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import Modal from '../prescription-modal.svelte';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}><Modal /></QueryClientProvider>
