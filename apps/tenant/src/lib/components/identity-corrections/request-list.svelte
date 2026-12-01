<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ColumnDef } from '@tanstack/table-core';
	import { renderComponent } from '@cariva/ui/components/ui/data-table/render-helpers.js';
	import { DataTable } from '@cariva/ui/components/data-table/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { correctionFieldSummary, correctionDate } from '$lib/utils/identity-corrections';
	import StatusBadge from './status-badge.svelte';
	import { useCorrections } from '$lib/hooks/identity-corrections/use-corrections';
	import OpenRequest from './open-request.svelte';
	let { patient }: { patient: string } = $props();
	let status = $state('');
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

		{
			id: 'changes',
			header: 'Requested changes',
			enableSorting: false,
			cell: (info) => correctionFieldSummary(info.row.original.changes)
		},
		{
			accessorKey: 'status',
			header: 'Status',
			enableSorting: false,
			cell: (info) => renderComponent(StatusBadge, { status: info.row.original.status })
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
			id: 'actions',
			header: '',
			enableSorting: false,
			cell: (info) => renderComponent(OpenRequest, { record: info.row.original })
		}
	];
</script>

<div class="space-y-4">
	<div>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 class="text-base font-semibold">Identity requests</h2>
			<Button
				variant="secondary"
				size="sm"
				href={`${resolve('/(protected)/patients/requests')}?patient_uid=${encodeURIComponent(patient)}`}
				>View in requests</Button
			>
		</div>
		<p class="mt-1 text-sm text-muted-foreground">
			Track requests sent for this patient. Pending review means a decision has not been recorded
			yet.
		</p>
	</div>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<FilterChip
			label="Status"
			value={status}
			defaultValue=""
			onValueChange={(value) => {
				status = typeof value === 'string' ? value : '';
				offset = 0;
			}}
			options={[
				{ value: '', label: 'All statuses' },
				{ value: 'pending', label: 'Pending review' },
				{ value: 'approved', label: 'Approved' },
				{ value: 'rejected', label: 'Rejected' },
				{ value: 'cancelled', label: 'Cancelled' }
			]}
		/>
		<Button
			variant="secondary"
			disabled={query.isFetching}
			onclick={() => {
				void query.refetch();
			}}><RefreshCw class="size-3" aria-hidden="true" />Refresh requests</Button
		>
	</div>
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
