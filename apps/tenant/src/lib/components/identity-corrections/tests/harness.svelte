<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import ProposalForm from '../proposal-form.svelte';
	let { client, patient }: { client: QueryClient; patient: LinkedTenantPatientDetails } = $props();
</script>

<QueryClientProvider {client}><ProposalForm {patient} onClose={() => {}} /></QueryClientProvider>
