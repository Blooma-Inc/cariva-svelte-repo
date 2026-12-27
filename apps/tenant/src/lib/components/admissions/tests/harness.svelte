<script lang="ts">
	import type { Component } from 'svelte';
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	let { client, Content }: { client: QueryClient; Content: Component } = $props();
</script>

<QueryClientProvider {client}><Content /></QueryClientProvider>
