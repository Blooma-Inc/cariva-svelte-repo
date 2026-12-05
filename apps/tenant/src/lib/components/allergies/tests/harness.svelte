<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import AllergyModal from '../allergy-modal.svelte';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}>
	<AllergyModal />
</QueryClientProvider>
