<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { replaceState } from '$app/navigation';
	import type { ColumnDef } from '@tanstack/table-core';
	import { renderComponent } from '@cariva/ui/components/ui/data-table/render-helpers.js';
	import { DataTable, DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { DateRangeField } from '@cariva/ui/components/date-fields/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { superForm } from 'sveltekit-superforms';
	import { getLocalTimeZone, parseDate } from '@internationalized/date';
	import { stores } from '$lib/store/index.svelte';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { useTenantCorrections } from '$lib/hooks/identity-corrections/use-tenant-corrections';
	import {
		canReadCorrections,
		correctionDate,
		correctionFieldSummary,
		correctionStatusLabels
	} from '$lib/utils/identity-corrections';
	import {
		correctionDateBounds,
		tenantCorrectionParams,
		type TenantCorrectionSummary
	} from '$lib/utils/tenant-correction-requests';
	import StatusBadge from '$lib/components/identity-corrections/status-badge.svelte';
	import OpenRequest from '$lib/components/identity-corrections/open-request.svelte';
	import RequestPatient from '$lib/components/identity-corrections/request-patient.svelte';
	import ROUTES from '$lib/configs/routes.svelte';

	const filters = superForm({ search: '', start: '', end: '' }, { SPA: true });
	const { form: values, enhance } = filters;
	const search = useDebounce(() => $values.search.trim());
	const timezone = getLocalTimeZone();
	let status = $state<'' | IdentityCorrection['status']>('');
	let offset = $state(0);
	let limit = $state(20);
	const patient = $derived(page.url.searchParams.get('patient_uid') || undefined);
	const bounds = $derived(correctionDateBounds($values.start, $values.end, timezone));
	const params = $derived({
		q: search.value || undefined,
		status: status || undefined,
		patient_uid: patient,
		...bounds,
		offset,
		limit
	});
	const valid = $derived(tenantCorrectionParams.safeParse(params).success);
	const filtered = $derived(
		!!($values.search || status || patient || $values.start || $values.end)
	);
	const query = useTenantCorrections(() => params);
	$effect(() => {
		void search.value;
		void status;
		void patient;
		void bounds;
		offset = 0;
	});
	function clearFilters() {
		$values = { search: '', start: '', end: '' };
		status = '';
		offset = 0;
		if (patient) {
			const url = new URL(page.url);
			url.searchParams.delete('patient_uid');
			replaceState(
				resolve(`${ROUTES.PATIENT_REQUESTS.path}?${url.searchParams}${url.hash}`),
				page.state
			);
		}
	}
	const columns: ColumnDef<TenantCorrectionSummary, unknown>[] = [
		{ accessorKey: 'uid', header: 'Reference', enableSorting: false },
		{
			id: 'patient',
			header: 'Patient',
			enableSorting: false,
			cell: (info) => renderComponent(RequestPatient, { patient: info.row.original.patient })
		},
		{
			id: 'changes',
			header: 'Requested changes',
			enableSorting: false,
			cell: (info) =>
				correctionFieldSummary(
					Object.fromEntries(info.row.original.changed_fields.map((field) => [field, true]))
				)
		},
		{
			accessorKey: 'status',
			header: 'Status',
			enableSorting: false,
			cell: (info) => renderComponent(StatusBadge, { status: info.row.original.status })
		},
		{
			id: 'submitted_by',
			header: 'Submitted by',
			enableSorting: false,
			cell: (info) => info.row.original.submitted_by?.display_name || '-'
		},
		{
			accessorKey: 'created_at',
			header: 'Submitted',
			enableSorting: false,
			cell: (info) => correctionDate(info.row.original.created_at)
		},
		{
			accessorKey: 'decided_at',
			header: 'Decision date',
			enableSorting: false,
			cell: (info) => correctionDate(info.row.original.decided_at)
		},
		{
			accessorKey: 'decision_reason',
			header: 'Decision reason',
			enableSorting: false,
			cell: (info) => info.row.original.decision_reason || '-'
		},
		{
			id: 'actions',
			header: '',
			enableSorting: false,
			cell: (info) =>
				renderComponent(OpenRequest, {
					record: info.row.original,
					allowed: info.row.original.allowed_actions.includes('view')
				})
		}
	];
</script>

<div class="flex min-w-0 flex-col gap-4">
	<div>
		<Heading>Patient requests</Heading><Paragraph size="sm" muted
			>Track identity correction requests submitted by your tenant. Pending review means no decision
			has been recorded.</Paragraph
		>
	</div>
	{#if !canReadCorrections(stores)}
		<EmptyState
			title="Request access restricted"
			description="You need patient and correction request read permissions to view this list."
		/>
	{:else}
		<form
			use:enhance
			onsubmit={(event) => event.preventDefault()}
			class="flex flex-wrap items-center gap-3"
		>
			<div class="min-w-64 flex-1">
				<FormField form={filters} name="search"
					><DataTableSearch
						aria-label="Search patient requests"
						placeholder="Search by patient name, number or request reference"
						maxlength={200}
						bind:value={$values.search}
					/></FormField
				>
			</div>
			<FilterChip
				label="Status"
				value={status}
				defaultValue=""
				onValueChange={(value) => {
					status =
						typeof value === 'string' && value in correctionStatusLabels
							? (value as IdentityCorrection['status'])
							: '';
					offset = 0;
				}}
				options={[
					{ value: '', label: 'All statuses' },
					...Object.entries(correctionStatusLabels).map(([value, label]) => ({ value, label }))
				]}
			/>
			<div class="w-full sm:w-80">
				<FormField form={filters} name="start"
					><DateRangeField
						label="Submitted dates (optional)"
						value={{
							start: $values.start ? parseDate($values.start) : undefined,
							end: $values.end ? parseDate($values.end) : undefined
						}}
						onValueChange={(range) => {
							$values.start = range.start?.toString() ?? '';
							$values.end = range.end?.toString() ?? '';
							offset = 0;
						}}
					/></FormField
				>
			</div>
			{#if filtered}<Button type="button" variant="secondary" onclick={clearFilters}
					>Clear filters</Button
				>{/if}
			<Button
				type="button"
				variant="secondary"
				disabled={query.isFetching || !valid}
				onclick={() => {
					void query.refetch();
				}}><RefreshCw class="size-3" aria-hidden="true" />Refresh requests</Button
			>
		</form>
		<p class="text-xs text-muted-foreground">
			Submission dates include the full selected days in {timezone}.
		</p>
		{#if patient}<p class="text-sm text-muted-foreground">
				Showing requests for the selected patient. Clear filters to see all patients.
			</p>{/if}
		{#snippet empty()}<EmptyState
				kind={filtered ? 'no-results' : 'empty'}
				title={filtered ? 'No matching requests' : 'No identity correction requests yet'}
				description={filtered
					? 'Try another search, status or submission date.'
					: 'Requests submitted for your patients will appear here.'}
				actionLabel={filtered ? 'Clear filters' : undefined}
				onAction={filtered ? clearFilters : undefined}
			/>{/snippet}
		{#if !valid}<EmptyState
				kind="no-results"
				title="Check the request filters"
				description="Choose a valid patient and date range, and keep searches within 200 characters."
				actionLabel="Clear filters"
				onAction={clearFilters}
			/>{:else}
			<DataTable
				{columns}
				data={query.data?.items ?? []}
				status={query.status}
				{limit}
				getRowId={(row) => row.uid}
				emptyDataNode={empty}
				showPagination={query.status === 'success'}
				paginationProps={{
					meta: {
						type: 'offset',
						total: query.data?.total ?? 0,
						page: Math.floor(offset / limit) + 1,
						perPage: limit,
						totalPages: Math.ceil((query.data?.total ?? 0) / limit)
					},
					isLoading: query.isFetching,
					onPageChange: (page) => {
						offset = (page - 1) * limit;
					},
					onPerPageChange: (size) => {
						limit = size;
						offset = 0;
					}
				}}
				errorDataProps={{
					title: 'Unable to load patient requests',
					errorDescription: 'Please retry loading the request list.',
					onRetry: () => {
						void query.refetch();
					}
				}}
			/>
		{/if}
	{/if}
</div>
