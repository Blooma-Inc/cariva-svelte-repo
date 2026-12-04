<script lang="ts">
	import './layout.css';
	import ModalBank from '$lib/components/modal-bank.svelte';
	import TanstackQueryProvider from '$lib/requests/query.tanstack.svelte';
	import { Toaster } from 'svelte-sonner';
	import NoNetworkPrompt from '$lib/components/no-network-prompt.svelte';

	let { children } = $props();
</script>

<NoNetworkPrompt />
<Toaster position="top-right" />
<TanstackQueryProvider>
	{@render children()}
	<ModalBank />
</TanstackQueryProvider>
