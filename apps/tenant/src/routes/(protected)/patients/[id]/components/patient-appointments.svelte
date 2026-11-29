<script lang="ts">
	import type { ColumnDef } from '@tanstack/table-core';
	import { superForm } from 'sveltekit-superforms';
	import { getLocalTimeZone } from '@internationalized/date';
	import { DataTable, DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import {
		renderComponent,
		textSnippet
	} from '@cariva/ui/components/ui/data-table/render-helpers.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import {
		appointmentBranch,
		canReadAppointments,
		canBookAppointments
	} from '$lib/utils/appointment-booking';
	import { appointmentStatuses } from '$lib/utils/appointment-workspace';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { patientName } from '$lib/utils/patient-profile';
	import { isTimezone } from '$lib/validators/branch-hours';
	import { useAppointmentList } from '$lib/hooks/appointments/use-appointment-workspace';
	import { useOffsetPagination } from '$lib/hooks/app/use-offset-pagination.svelte';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { parseError } from '$lib/utils/errorHandler';
	import BookAppointment from '$lib/components/appointments/book-appointment.svelte';
	import Status from '$lib/components/appointments/appointment-status.svelte';
	let { data }: { data: LinkedTenantPatientDetails } = $props();
	const branch = $derived(appointmentBranch(stores));
	const branchUid = () => branch?.branch_uid ?? '';
	const allowed = $derived(
		canReadAppointments(stores, branchUid()) &&
			stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ)
	);
	const timezone = $derived(
		branch && isTimezone(branch.timezone) ? branch.timezone : getLocalTimeZone()
	);
	const filters = superForm({ search: '', status: '', view: 'upcoming' }, { SPA: true });
	const { form: values } = filters;
	const search = useDebounce(() => $values.search.trim());
	const cutoff = new Date().toISOString();
	const params = $state<AppointmentListParams>({ limit: 10, offset: 0 });
	$effect(() => {
		params.patient_uid = data.patient_uid;
		params.q = search.value || undefined;
		params.status = ($values.status || undefined) as AppointmentStatus | undefined;
		params.period_start = $values.view === 'upcoming' ? cutoff : undefined;
		params.offset = 0;
	});
	const query = useAppointmentList(
		branchUid,
		() => ({ ...params, patient_uid: data.patient_uid }),
		() => allowed && !!data.patient_uid
	);
	const pagination = useOffsetPagination(query, params);
	const filtered = $derived(!!($values.search || $values.status));
	function clear() {
		$values.search = '';
		$values.status = '';
	}
	function open(uid: string) {
		if (!allowed) return;
		stores.AppStore.toggleModals({
			name: AppModals.APPOINTMENT_DETAILS_MODAL,
			open: true,
			branch_uid: branchUid(),
			appointment_uid: uid
		});
	}
	const columns: ColumnDef<AppointmentListItem, unknown>[] = [
		{
			accessorKey: 'starts_at',
			header: 'Date and time',
			enableSorting: false,
			cell: ({ row }) =>
				renderComponent(Button, {
					variant: 'link',
					children: textSnippet(encounterDate(row.original.starts_at, timezone)),
					onclick: () => open(row.original.uid)
				})
		},
		{
			accessorKey: 'ends_at',
			header: 'Ends',
			enableSorting: false,
			cell: ({ row }) => encounterDate(row.original.ends_at, timezone)
		},
		{
			id: 'service',
			header: 'Service',
			enableSorting: false,
			cell: ({ row }) => row.original.service?.name ?? 'Service unavailable'
		},
		{
			id: 'practitioner',
			header: 'Practitioner',
			enableSorting: false,
			cell: ({ row }) => row.original.practitioner?.display_name ?? 'Practitioner unavailable'
		},
		{
			accessorKey: 'status',
			header: 'Status',
			enableSorting: false,
			cell: ({ row }) => renderComponent(Status, { status: row.original.status })
		}
	];
	$effect(() => {
		const total = query.data?.meta.total;
		if (query.isSuccess && total !== undefined && params.offset > 0 && params.offset >= total)
			params.offset = Math.max(0, Math.ceil(total / params.limit) - 1) * params.limit;
	});
</script>

{#snippet empty()}
	<EmptyState
		kind={filtered ? 'no-results' : 'empty'}
		title={filtered
			? 'No matching appointments'
			: $values.view === 'upcoming'
				? 'No upcoming appointments'
				: 'No appointments yet'}
		description={filtered
			? 'Try another search or clear your filters.'
			: $values.view === 'upcoming'
				? 'Switch to all history to see earlier appointments, or book a new appointment.'
				: 'Appointments booked for this patient at the current branch appear here.'}
		actionLabel={filtered
			? 'Clear filters'
			: canBookAppointments(stores, branchUid())
				? 'Book appointment'
				: undefined}
		onAction={filtered
			? clear
			: canBookAppointments(stores, branchUid())
				? () =>
						stores.AppStore.toggleModals({
							name: AppModals.APPOINTMENT_FORM_MODAL,
							open: true,
							patient: {
								uid: data.patient_uid,
								label: `${patientName(data.patient)} · ${data.patient_no}`
							}
						})
				: undefined}
	/>
{/snippet}
<div class="flex min-w-0 flex-col gap-5">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-lg font-semibold">Appointments</h2>
			<p class="text-sm text-muted-foreground">
				{branch?.branch_name ?? 'Current branch'} · Patient booking history
			</p>
		</div>
		{#if allowed}<BookAppointment
				patient={{
					uid: data.patient_uid,
					label: `${patientName(data.patient)} · ${data.patient_no}`
				}}
			/>{/if}
	</div>
	{#if !branch}<EmptyState
			title="No branch context"
			description="Sign in with an active branch assignment to view this patient’s appointments."
		/>
	{:else if !allowed}<EmptyState
			title="Appointment access restricted"
			description="You do not have permission to view these appointments."
		/>
	{:else}
		<div class="flex flex-wrap items-center gap-2">
			<FormField form={filters} name="search"
				><DataTableSearch
					aria-label="Search patient appointments"
					placeholder="Search this patient’s appointments"
					type="search"
					bind:value={$values.search}
				/></FormField
			>
			<FilterChip
				label="View"
				value={$values.view}
				defaultValue="upcoming"
				options={[
					{ value: 'upcoming', label: 'Upcoming & ongoing' },
					{ value: 'all', label: 'All history' }
				]}
				onValueChange={(v) => {
					$values.view = v === 'all' ? 'all' : 'upcoming';
				}}
			/>
			<FilterChip
				label="Status"
				value={$values.status || null}
				options={Object.entries(appointmentStatuses).map(([value, label]) => ({ value, label }))}
				onValueChange={(v) => {
					$values.status = typeof v === 'string' ? v : '';
				}}
			/>
			{#if filtered}<Button variant="secondary" onclick={clear}>Clear filters</Button>{/if}
		</div>
		<p class="text-xs text-muted-foreground">
			Times use {timezone}. Appointments are listed earliest first. Select a date to view details
			and available actions.
		</p>
		<DataTable
			{columns}
			data={query.data?.data ?? []}
			status={query.status}
			limit={params.limit}
			getRowId={(row) => row.uid}
			showPagination={query.isSuccess}
			paginationProps={{
				meta: pagination.paginationMeta,
				isLoading: query.isFetching,
				onPageChange: pagination.handlePageChange,
				onPerPageChange: pagination.handlePerPageChange
			}}
			emptyDataNode={empty}
			errorDataProps={{
				title: 'Couldn’t load appointments',
				errorDescription: query.error ? parseError(query.error) : '',
				onRetry: () => query.refetch()
			}}
		/>
	{/if}
</div>
