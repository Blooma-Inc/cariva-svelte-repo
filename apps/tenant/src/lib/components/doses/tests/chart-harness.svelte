<script lang="ts">
	import { QueryClientProvider, type QueryClient } from '@tanstack/svelte-query';
	import MedicationChart from '../medication-chart.svelte';
	import { scope } from './fixtures';
	let { client }: { client: QueryClient } = $props();
</script>

<QueryClientProvider {client}
	><MedicationChart {scope} patientNo="CAR/SRH/0512" /></QueryClientProvider
>
