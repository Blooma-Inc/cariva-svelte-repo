<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { superForm } from 'sveltekit-superforms';
	import BedSingleIcon from '@lucide/svelte/icons/bed-single';
	import {
		DataTable,
		DataTablePagination,
		DataTableSearch
	} from '@cariva/ui/components/data-table/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card, CardHeader } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useAdmissions } from '$lib/hooks/admissions/use-admissions';
	import { useFetchWards } from '$lib/hooks/facility/use-fetch-wards';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { useOffsetPagination } from '$lib/hooks/app/use-offset-pagination.svelte';
	import { canReadEncounters } from '$lib/utils/encounter-workspace';
	import { admissionStatuses } from '$lib/utils/admissions';
	import { parseError } from '$lib/utils/errorHandler';
	import AdmissionCard from './admission-card.svelte';
	import { admissionColumns } from './admission-columns';
	let { context }: { context: AppointmentBranchContext } = $props();
	const phone = new MediaQuery('max-width: 767px');
	const scope = $derived<AdmissionScope>({
		tenantUid: stores.AppStore.currentTenant.uid ?? '',
		branchUid: context.branch_uid
	});
	const filters = superForm({ search: '', ward: '', bed: '', status: 'admitted' }, { SPA: true });
	const { form: data } = filters;
	const search = useDebounce(() => $data.search.trim());
	const params = $state<AdmissionQueryParams>({ limit: 10, offset: 0, status: 'admitted' });
	$effect(() => {
		params.q = search.value || undefined;
		params.status = ($data.status || undefined) as AdmissionStatus | undefined;
		params.ward_uid = $data.ward || undefined;
		params.has_bed = $data.bed ? $data.bed === 'assigned' : undefined;
		params.offset = 0;
	});
	const query = useAdmissions(
		() => scope,
		() => params
	);
	const current = useAdmissions(
		() => scope,
		() => ({ limit: 10, offset: 0, status: 'admitted' })
	);
	const waiting = useAdmissions(
		() => scope,
		() => ({ limit: 10, offset: 0, status: 'admitted', has_bed: false })
	);
	const summary = $derived.by(() => {
		if (!current.data || !waiting.data) return '';
		const total = current.data.meta.total;
		return ` has ${total} current ${total === 1 ? 'inpatient' : 'inpatients'}, ${waiting.data.meta.total || 'none'} waiting for a bed`;
	});
	const canReadWards = $derived(stores.PermissionStore.can(PERMISSIONS.WARDS_READ));
	const wards = useFetchWards(
		() => context.branch_uid,
		() => canReadWards
	);
	const pagination = useOffsetPagination(query, params);
	const filtered = $derived(
		!!($data.search || $data.ward || $data.bed) || $data.status !== 'admitted'
	);
	const ended = $derived($data.status !== 'admitted');
	const timezone = $derived(context.timezone);
	const onOpen = $derived(canReadEncounters(stores, context.branch_uid) ? openStay : undefined);
	const columns = $derived(admissionColumns(timezone, ended, onOpen));
	function openStay(item: AdmissionItem) {
		if (canReadEncounters(stores, item.branch_uid))
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: item.branch_uid,
				encounter_uid: item.encounter_uid
			});
	}
	function clear() {
		$data.search = '';
		$data.ward = '';
		$data.bed = '';
		$data.status = 'admitted';
	}
	function place(field: 'ward' | 'bed', value: unknown) {
		$data[field] = typeof value === 'string' ? value : '';
		if ($data[field]) $data.status = 'admitted';
	}
	function setStatus(value: unknown) {
		$data.status = typeof value === 'string' ? value : '';
		if ($data.status !== 'admitted') {
			$data.ward = '';
			$data.bed = '';
		}
	}
	$effect(() => {
		const total = query.data?.meta.total;
		if (query.isSuccess && total !== undefined && params.offset > 0 && params.offset >= total)
			params.offset = Math.max(0, Math.ceil(total / params.limit) - 1) * params.limit;
	});
	const problem = $derived(
		query.isError
			? `${parseError(query.error).replace(/[.\s]*$/, '.')} This does not mean there are no inpatients.`
			: ''
	);
</script>

{#snippet empty()}
	<EmptyState
		kind={filtered ? 'no-results' : 'empty'}
		title={filtered ? 'No matching admissions' : 'No current inpatients'}
		description={filtered
			? 'Try another name or number, or clear your filters.'
			: 'Patients appear here once they are admitted. Admit a patient from their visit or their patient page.'}
		actionLabel={filtered ? 'Clear filters' : undefined}
		onAction={filtered ? clear : undefined}
		bordered={phone.current}
	/>
{/snippet}

<section class="flex min-w-0 flex-col gap-4">
	<Card class="overflow-hidden bg-primary text-white!">
		<CardHeader>
			<div class="flex items-center gap-3">
				<div class="rounded-lg bg-white/25 p-3">
					<BedSingleIcon class="size-6" aria-hidden="true" />
				</div>
				<div>
					<Heading level="h1">Admissions</Heading>
					<Paragraph>{context.branch_name}{summary}</Paragraph>
				</div>
			</div>
		</CardHeader>
	</Card>
	<div class="flex flex-wrap items-center gap-2">
		<FormField form={filters} name="search" class="w-full max-w-80"
			><DataTableSearch
				aria-label="Search admissions"
				placeholder="Search by name or patient number"
				type="search"
				bind:value={$data.search}
			/></FormField
		>
		{#if canReadWards}<FilterChip
				label="Ward"
				value={$data.ward || null}
				options={(wards.data ?? []).map((ward) => ({ value: ward.uid, label: ward.name }))}
				labels={{
					noResults: wards.isError
						? 'Couldn’t load wards. Refresh the page to try again.'
						: wards.isPending
							? 'Loading wards…'
							: 'No matching wards.'
				}}
				onValueChange={(value) => place('ward', value)}
			/>{/if}
		<FilterChip
			label="Bed"
			value={$data.bed || null}
			options={[
				{ value: 'waiting', label: 'Waiting for a bed' },
				{ value: 'assigned', label: 'Has a bed' }
			]}
			onValueChange={(value) => place('bed', value)}
		/>
		<FilterChip
			label="Status"
			value={$data.status || null}
			options={Object.entries(admissionStatuses).map(([value, label]) => ({ value, label }))}
			onValueChange={setStatus}
		/>
		{#if filtered}<Button variant="secondary" onclick={clear}>Clear filters</Button>{/if}
	</div>
	<Paragraph size="sm" muted>All times use {timezone}.</Paragraph>
	{#if phone.current}
		{#if query.isPending}<div class="space-y-3" role="status" aria-label="Loading admissions">
				{#each [0, 1, 2] as row (row)}<Card class="gap-3 p-4"
						><Skeleton class="h-6 w-40" /><Skeleton class="h-4 w-28" /><Skeleton
							class="h-5 w-48"
						/><Skeleton class="h-11 w-full" /></Card
					>{/each}
			</div>
		{:else if query.isError}<EmptyState
				bordered
				kind="error"
				title="Couldn’t load admissions"
				description={problem}
				onAction={() => {
					void query.refetch();
				}}
			/>
		{:else if !query.data?.data.length}{@render empty()}
		{:else}<ol class="space-y-3" aria-label="Admissions">
				{#each query.data.data as item (item.uid)}<li>
						<AdmissionCard {item} {timezone} {onOpen} />
					</li>{/each}
			</ol>
			{#if query.data.meta.total > 10}<div class="overflow-x-auto">
					<div class="min-w-max">
						<DataTablePagination
							meta={pagination.paginationMeta}
							isLoading={query.isFetching}
							onPageChange={pagination.handlePageChange}
							onPerPageChange={pagination.handlePerPageChange}
						/>
					</div>
				</div>{/if}{/if}
	{:else}<DataTable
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
				title: 'Couldn’t load admissions',
				errorDescription: problem,
				onRetry: () => query.refetch()
			}}
		/>{/if}
</section>
