<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import ActionForm from '../care-action-form.svelte';
	let { client, form }: { client: QueryClient; form: ComponentProps<typeof ActionForm> } = $props();
</script>

<QueryClientProvider {client}><ActionForm {...form} /></QueryClientProvider>
