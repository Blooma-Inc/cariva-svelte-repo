<script lang="ts">
	import type { ColumnDef } from '@tanstack/table-core';
	import { renderComponent } from '@cariva/ui/components/ui/data-table/render-helpers.js';
	import { DataTable } from '@cariva/ui/components/data-table/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useCorrections } from '$lib/hooks/identity-corrections/use-corrections';
	import OpenRequest from './open-request.svelte';
	let { patient = '' }: { patient?: string } = $props();
	let status = $state('pending');
	let offset = $state(0);
	let limit = $state(10);
	const query = useCorrections(
		() => patient,
		() => ({ status: status || undefined, offset, limit })
	);
	const columns: ColumnDef<IdentityCorrection, unknown>[] = [
		{
			accessorKey: 'uid',
			header: 'Request',
			enableSorting: false,
			cell: (info) => info.row.original.uid.slice(0, 8)
		},
		{ accessorKey: 'patient_uid', header: 'Patient ID', enableSorting: false },
		{ accessorKey: 'status', header: 'Status', enableSorting: false },
		{ accessorKey: 'origin', header: 'Submitted by', enableSorting: false },
		{
			accessorKey: 'created_at',
			header: 'Submitted',
			enableSorting: false,
			cell: (info) =>
				new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
					new Date(info.row.original.created_at)
				)
		},
		{
			id: 'actions',
			header: '',
			enableSorting: false,
			cell: (info) => renderComponent(OpenRequest, { record: info.row.original })
		}
	];
</script>

<div class="space-y-4">
	<FilterChip
		label="Status"
		value={status}
		defaultValue="pending"
		onValueChange={(value) => {
			status = typeof value === 'string' ? value : 'pending';
			offset = 0;
		}}
		options={[
			{ value: '', label: 'All statuses' },
			{ value: 'pending', label: 'Pending' },
			{ value: 'approved', label: 'Approved' },
			{ value: 'rejected', label: 'Rejected' },
			{ value: 'cancelled', label: 'Cancelled' }
		]}
	/>
	{#snippet empty()}{#if status}<EmptyState
				compact
				kind="no-results"
				title="No correction requests with this status"
				description="Try another status or show all requests."
				actionLabel="Show all statuses"
				onAction={() => {
					status = '';
					offset = 0;
				}}
			/>{:else}<EmptyState
				compact
				title="No correction requests yet"
				description="Identity correction requests will appear here once submitted."
			/>{/if}{/snippet}
	<DataTable
		{columns}
		status={query.status}
		data={query.data?.items ?? []}
		{limit}
		getRowId={(row) => row.uid}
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
			title: 'Unable to load correction requests',
			errorDescription: 'Please retry loading the request list.',
			onRetry: () => {
				void query.refetch();
			}
		}}
		emptyDataNode={empty}
	/>
</div>
