<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PatientRecord from '$routes/(protected)/patients/[id]/components/patient-record.svelte';
	import Overview from '$routes/(protected)/patients/[id]/components/patient-overview-card.svelte';
	import { patientTab, type PatientTab } from '$lib/utils/patient-profile';
	import { DataTable } from '@cariva/ui/components/data-table/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { encounterColumns } from '$lib/components/encounters/encounter-columns';
	import { sample } from './sample';
	const tab = $derived(patientTab(page.url.searchParams.get('tab'), true, true));
	let selected = $state('');
	const columns = encounterColumns(
		(uid) => (selected = uid),
		() => 'Africa/Lagos'
	);
	const records = [
		{
			uid: 'example-1',
			encounter_no: 'ENC/2026/000012',
			encounter_class: 'outpatient',
			encounter_types: ['Follow-up review'],
			status: 'in_progress',
			started_at: '2026-11-29T09:00:00Z',
			primary_practitioner_uid: 'example-doctor',
			primary_practitioner: { uid: 'example-doctor', display_name: 'Dr. Grace Eze' }
		},
		{
			uid: 'example-2',
			encounter_no: 'ENC/2026/000008',
			encounter_class: 'outpatient',
			encounter_types: ['Initial assessment'],
			status: 'completed',
			started_at: '2026-11-20T10:00:00Z',
			primary_practitioner_uid: 'example-doctor',
			primary_practitioner: { uid: 'example-doctor', display_name: 'Dr. Grace Eze' }
		}
	] as EncounterItem[];
	function change(value: PatientTab) {
		void goto(resolve(`/preview/patient-profile?tab=${value}`), {
			keepFocus: true,
			noScroll: true
		});
	}
</script>

<svelte:head><title>Patient profile layout · Cariva</title></svelte:head>
<main class="min-h-screen bg-primary/5 p-4 sm:p-6">
	<div class="mx-auto max-w-7xl space-y-4">
		<p class="text-sm text-muted-foreground">Patient profile preview · fictional data</p>
		{#snippet overview()}<Overview
				metrics={[
					{ label: 'Registered', value: '12 Jun 2026' },
					{ label: 'Latest encounter', value: '29 Nov 2026, 10:00' },
					{
						label: 'Next booked appointment',
						value: '3 Dec 2026, 09:00',
						onOpen: () => change('appointments')
					},
					{ label: 'Admission', value: 'Not currently admitted' },
					{ label: 'Insurance on file', value: 'Example Health Plan' },
					{ label: 'Branch context', value: 'Main branch' }
				]}
				scope="Visit information is for Main branch. Times use Africa/Lagos."
				onEncounters={() => change('encounters')}
			/>{/snippet}
		{#snippet appointments()}<div class="space-y-4">
				<h2 class="text-lg font-semibold">Appointments</h2>
				<p class="text-sm text-muted-foreground">Main branch · Example booking history</p>
				<div class="space-y-2 rounded-lg border p-4">
					<p class="font-medium">3 Dec 2026, 09:00 – 09:30</p>
					<p class="text-sm">Follow-up review · Dr. Grace Eze</p>
					<p class="text-sm text-primary">Booked</p>
				</div>
				<p class="text-xs text-muted-foreground">
					The live patient tab includes search, status filters, pagination, and appointment details.
				</p>
			</div>{/snippet}
		{#snippet encounters()}<div class="space-y-4">
				<h2 class="text-lg font-semibold">Encounters</h2>
				<p class="text-sm text-muted-foreground">Example visits for this patient.</p>
				<DataTable
					{columns}
					data={records}
					status="success"
					limit={10}
					getRowId={(row) => row.uid}
					paginationProps={{
						meta: { type: 'offset', total: 2, page: 1, perPage: 10, totalPages: 1 },
						isLoading: false,
						onPageChange: () => {},
						onPerPageChange: () => {}
					}}
					errorDataProps={{
						title: 'Couldn’t load encounters',
						errorDescription: '',
						onRetry: () => {}
					}}
				/>{#if selected}<p class="text-sm text-muted-foreground">
						Selected demo encounter: {selected}
					</p>
					<Button variant="secondary" onclick={() => (selected = '')}>Close example</Button>{/if}
			</div>{/snippet}
		<PatientRecord
			data={sample}
			{tab}
			onTabChange={change}
			{overview}
			{encounters}
			{appointments}
			timezone="Africa/Lagos"
		/>
	</div>
</main>
