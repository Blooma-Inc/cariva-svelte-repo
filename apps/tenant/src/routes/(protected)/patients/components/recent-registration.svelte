<script lang="ts">
	import { columns } from '../data/patient-columns';
	import { DataTable, DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { superForm } from 'sveltekit-superforms';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useOffsetPagination } from '$lib/hooks/app/use-offset-pagination.svelte';
	import { useFetchTenantPatients } from '$lib/hooks/patients/use-fetch-tenant-patients';

	const filters = superForm({ search: '' }, { SPA: true });
	const { form: values } = filters;
	const search = useDebounce(() => $values.search.trim());
	const params: PatientSearchParams = $state({
		limit: 30,
		offset: 0,
		first_name: null,
		last_name: null,
		other_name: null,
		date_of_birth: null,
		gender: null,
		patient_no: null,
		imported_patient_no: null,
		nin: null
	});

	$effect(() => {
		params.q = search.value || undefined;
		params.offset = 0;
	});
	const query = useFetchTenantPatients(params);
	const { paginationMeta, handlePageChange, handlePerPageChange } = useOffsetPagination(
		query,
		params
	);
</script>

{#snippet EmptyPatient()}
	<EmptyState
		kind={search.value ? 'no-results' : 'empty'}
		title={search.value ? 'No matching patients' : 'No patients registered yet'}
		description={search.value
			? 'Try a name or patient number, or clear the search.'
			: 'Registered patients will appear here.'}
		actionLabel={search.value ? 'Clear search' : undefined}
		onAction={search.value
			? () => {
					$values.search = '';
				}
			: undefined}
	/>
{/snippet}
<div class="flex min-w-0 flex-col gap-4">
	{#if !stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ)}<EmptyState
			title="Patient access restricted"
			description="You do not have permission to view patients."
		/>{:else}
		<FormField form={filters} name="search"
			><DataTableSearch
				aria-label="Search patients"
				placeholder="Search by name or patient number"
				bind:value={$values.search}
			/></FormField
		>
		{#if $values.search}<Button
				class="w-fit"
				variant="secondary"
				onclick={() => {
					$values.search = '';
				}}>Clear search</Button
			>{/if}
		<DataTable
			limit={params.limit}
			status={query.status}
			{columns}
			data={query.data?.data ?? []}
			showPagination={query.status === 'success'}
			paginationProps={{
				meta: paginationMeta,
				isLoading: query.isLoading,
				onPageChange: handlePageChange,
				onPerPageChange: handlePerPageChange
			}}
			errorDataProps={{
				title: 'Failed to load patients',
				errorDescription: 'Could not retrieve the patient list. Please try again.',
				onRetry: query.refetch
			}}
			emptyDataNode={EmptyPatient}
		/>
	{/if}
</div>
