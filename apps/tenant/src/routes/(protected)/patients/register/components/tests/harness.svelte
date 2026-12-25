<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import NewPatientForm from '../new-patient-form.svelte';
	let { client, onNavigate }: { client: QueryClient; onNavigate?: () => void } = $props();
</script>

<QueryClientProvider {client}><NewPatientForm embedded {onNavigate} /></QueryClientProvider>
