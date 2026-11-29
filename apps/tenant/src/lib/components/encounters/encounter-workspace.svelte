<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import type { CalendarDate } from '@internationalized/date';
	import { DataTable, DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { DateField } from '@cariva/ui/components/date-fields/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import {
		canReadEncounters,
		encounterStatuses,
		encounterDayBounds
	} from '$lib/utils/encounter-workspace';
	import { encounterColumns } from './encounter-columns';
	import { useOffsetPagination } from '$lib/hooks/app/use-offset-pagination.svelte';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { parseError } from '$lib/utils/errorHandler';
	import CreateEncounter from '$routes/(protected)/patients/[id]/components/create-encounter.svelte';
	let { branchUid, patientUid }: { branchUid: string; patientUid: string } = $props();
	const allowed = $derived(canReadEncounters(stores, branchUid));
	const context = useEncounterRead<EncounterBranchContext>(() => branchUid, 'context');
	const timezone = $derived(context.data?.data.timezone ?? '');
	const filters = superForm({ search: '', status: '', care: '', from: '', to: '' }, { SPA: true });
	const { form: data } = filters;
	const search = useDebounce(() => $data.search.trim());
	let from = $state<CalendarDate>();
	let to = $state<CalendarDate>();
	const invalidRange = $derived(!!from && !!to && from.compare(to) > 0);
	const params = $state<EncounterQueryParams>({ limit: 10, offset: 0 });
	$effect(() => {
		params.q = search.value || undefined;
		params.status = ($data.status || undefined) as EncounterStatus | undefined;
		params.encounter_class = ($data.care || undefined) as EncounterClass | undefined;
		params.patient_uid = patientUid || undefined;
		const bounds = encounterDayBounds(from, to, timezone);
		params.started_from = bounds.started_from;
		params.started_to = bounds.started_to;
		params.offset = 0;
	});
	const query = useEncounterRead<EncounterItem[]>(
		() => branchUid,
		'list',
		() => ({ ...params, patient_uid: patientUid }),
		() => '',
		() => context.isSuccess && !!patientUid && !invalidRange
	);
	const pagination = useOffsetPagination(query, params);
	const filtered = $derived(!!($data.search || $data.status || $data.care || from || to));
	function clear() {
		$data.search = '';
		$data.status = '';
		$data.care = '';
		from = undefined;
		to = undefined;
	}
	function open(uid: string) {
		if (allowed)
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: branchUid,
				encounter_uid: uid
			});
	}
	const columns = encounterColumns(open, () => timezone);
	$effect(() => {
		const total = query.data?.meta.total;
		if (query.isSuccess && total !== undefined && params.offset > 0 && params.offset >= total)
			params.offset = Math.max(0, Math.ceil(total / params.limit) - 1) * params.limit;
	});
</script>

{#snippet empty()}
	<EmptyState
		kind={filtered ? 'no-results' : 'empty'}
		title={filtered ? 'No matching encounters' : 'No encounters yet'}
		description={filtered
			? 'Try another search or clear your filters.'
			: 'Encounters appear when a visit is started from an appointment or a patient profile.'}
		actionLabel={filtered ? 'Clear filters' : undefined}
		onAction={filtered ? clear : undefined}
	/>
{/snippet}
<div class="flex min-w-0 flex-col gap-5">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<Heading level="h3">Encounters</Heading><Paragraph muted
				>{context.data?.data.name ?? 'Current branch'} · Visits and care sessions</Paragraph
			>
		</div>
		{#if allowed && stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE)}
			<CreateEncounter {patientUid} {branchUid} branchName={context.data?.data.name ?? ''} />{/if}
	</div>
	{#if !allowed}<p role="alert">Your branch session or encounter access changed.</p>
	{:else if context.isError}<EmptyState
			kind="error"
			title="Couldn’t load branch context"
			description={parseError(context.error)}
			onAction={() => {
				void context.refetch();
			}}
		/>
	{:else}
		<div class="flex flex-wrap items-center gap-2">
			<FormField form={filters} name="search"
				><DataTableSearch
					aria-label="Search encounters"
					placeholder="Search this patient’s encounters"
					type="search"
					bind:value={$data.search}
				/></FormField
			>
			<FilterChip
				label="Status"
				value={$data.status || null}
				options={Object.entries(encounterStatuses).map(([value, label]) => ({ value, label }))}
				onValueChange={(v) => {
					$data.status = typeof v === 'string' ? v : '';
				}}
			/>
			<FilterChip
				label="Care setting"
				value={$data.care || null}
				options={[
					{ value: 'outpatient', label: 'Outpatient' },
					{ value: 'emergency', label: 'Emergency' },
					{ value: 'inpatient', label: 'Inpatient' }
				]}
				onValueChange={(v) => {
					$data.care = typeof v === 'string' ? v : '';
				}}
			/>
			{#if filtered}<Button variant="secondary" onclick={clear}>Clear filters</Button>{/if}
		</div>
		<div class="grid gap-3 sm:max-w-xl sm:grid-cols-2">
			<FormField form={filters} name="from"
				><DateField
					label="Started from (optional)"
					value={from}
					onValueChange={(v) => (from = v)}
				/></FormField
			><FormField form={filters} name="to"
				><DateField
					label="Started through (optional)"
					value={to}
					onValueChange={(v) => (to = v)}
				/></FormField
			>
		</div>
		{#if invalidRange}<p role="alert" class="text-sm text-destructive">
				The end date must be on or after the start date.
			</p>{/if}
		{#if timezone}<Paragraph size="sm" muted>All times use {timezone}.</Paragraph>{/if}
		{#if !invalidRange}<DataTable
				{columns}
				data={query.data?.data ?? []}
				status={context.isPending ? 'pending' : query.status}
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
					title: 'Couldn’t load encounters',
					errorDescription: query.error ? parseError(query.error) : '',
					onRetry: () => query.refetch()
				}}
			/>{/if}
	{/if}
</div>
