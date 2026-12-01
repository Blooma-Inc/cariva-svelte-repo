<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import PermissionsOverrideForm from '../index.svelte';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}>
	<PermissionsOverrideForm userUid="person" />
</QueryClientProvider>
