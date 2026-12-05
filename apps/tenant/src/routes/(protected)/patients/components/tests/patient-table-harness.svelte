<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import RecentRegistration from '../recent-registration.svelte';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}><RecentRegistration /></QueryClientProvider>
