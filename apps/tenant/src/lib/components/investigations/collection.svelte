<script lang="ts">
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { resolve } from '$app/paths';
	import { AppModals as CareModals } from '$lib/store/app/modal-types';
	import {
		investigationSession as careSession,
		canReadInvestigationHistory
	} from '$lib/utils/investigations';
	import { stores } from '$lib/store/index.svelte';
	import { useInvestigationCollection } from '$lib/hooks/investigations/use-investigation-collection';
	import { canReadInvestigationCollection } from '$lib/utils/investigations';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import { parseError } from '$lib/utils/errorHandler';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	let { scope }: { scope: InvestigationCollectionScope } = $props();
	const defaults = { search: '', status: 'all', priority: 'all', view: 'follow_up' };
	const form = superForm(
		{ ...defaults },
		{
			SPA: true,
			validators: zod4Client(
				z.object({
					search: z.string(),
					status: z.string(),
					priority: z.string(),
					view: z.string()
				})
			),
			onSubmit: ({ cancel }) => cancel()
		}
	);
	const { form: filters, enhance } = form;
	const search = $derived($filters.search);
	const status = $derived($filters.status);
	const priority = $derived($filters.priority);
	const view = $derived($filters.view);
	let offset = $state(0);
	const debounced = useDebounce(() => search.trim());
	const allowed = $derived(canReadInvestigationCollection(stores, scope));
	const params = $derived<InvestigationCollectionParams>({
		q: debounced.value,
		include_terminal: scope.kind !== 'patient' && view === 'all' ? true : undefined,
		limit: 10,
		offset,
		status:
			scope.kind === 'patient' && status !== 'all'
				? (status as InvestigationOrderItem['status'])
				: undefined,
		priority: priority === 'all' ? undefined : (priority as 'routine' | 'urgent'),
		view: scope.kind !== 'patient' ? (view as InvestigationCollectionParams['view']) : undefined
	});
	const query = useInvestigationCollection(
		() => scope,
		() => params
	);
	const total = $derived(query.data?.meta?.total ?? 0);
	const filtered = $derived(
		!!search ||
			status !== 'all' ||
			priority !== 'all' ||
			(scope.kind !== 'patient' && view !== 'follow_up')
	);
	let filterKey = '';
	$effect(() => {
		const key = JSON.stringify([scope, debounced.value, status, priority, view]);
		if (key !== filterKey) {
			filterKey = key;
			offset = 0;
		}
	});
	$effect(() => {
		if (query.isSuccess && offset > 0 && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
	function clear() {
		$filters = { ...defaults };
		offset = 0;
	}
	const statusOptions = [
		'all',
		'ordered',
		'accepted',
		'completed',
		'cancelled',
		'not_performed'
	].map((value) => ({
		value,
		label: value === 'all' ? 'All statuses' : snakeCaseToSentenceCase(value),
		enable: true
	}));
	const views = ['follow_up', 'pending', 'unreviewed', 'unresolved', 'critical', 'all'].map(
		(value) => ({ value, label: snakeCaseToSentenceCase(value), enable: true })
	);
</script>

{#if !allowed}<EmptyState
		title="Investigation history unavailable"
		description="Your permission or session changed."
	/>
{:else}
	<div class="space-y-4">
		<form use:enhance class="grid gap-3 sm:grid-cols-2">
			<FormField {form} name="search"
				><InputField
					label="Search investigations"
					maxlength={200}
					bind:value={$filters.search}
				/></FormField
			>
			{#if scope.kind !== 'patient'}<FormField {form} name="view"
					><SelectField
						type="single"
						label="Follow-up view"
						placeholder="Select view"
						selectables={views}
						bind:value={$filters.view}
					/></FormField
				>{:else}<FormField {form} name="status"
					><SelectField
						type="single"
						label="Order status"
						placeholder="Select status"
						selectables={statusOptions}
						bind:value={$filters.status}
					/></FormField
				>{/if}
			<FormField {form} name="priority"
				><SelectField
					type="single"
					label="Priority"
					placeholder="Select priority"
					selectables={['all', 'routine', 'urgent'].map((value) => ({
						value,
						label: value === 'all' ? 'All priorities' : snakeCaseToSentenceCase(value),
						enable: true
					}))}
					bind:value={$filters.priority}
				/></FormField
			>
			<div class="flex flex-wrap items-center gap-2">
				{#if filtered}<Button type="button" variant="secondary" onclick={clear}
						>Clear filters</Button
					>{/if}<Button
					type="button"
					variant="secondary"
					disabled={query.isFetching}
					onclick={() => {
						void query.refetch();
					}}>Refresh</Button
				>
			</div>
		</form>
		{#if query.isPending}<div class="space-y-3" aria-label="Loading investigation history">
				{#each [0, 1, 2] as row (row)}<Card class="gap-3 p-4"
						><Skeleton class="h-5 w-52" /><Skeleton class="h-4 w-40" /><Skeleton
							class="h-6 w-24"
						/><Skeleton class="h-16 w-full" /></Card
					>{/each}
			</div>
		{:else if query.isError}<EmptyState
				kind="error"
				title="Couldn’t load investigations"
				description={parseError(query.error)}
				onAction={() => {
					void query.refetch();
				}}
			/>
		{:else if !query.data?.data.items.length}<EmptyState
				kind={filtered ? 'no-results' : 'empty'}
				title={filtered
					? 'No matching investigations'
					: scope.kind === 'patient'
						? 'No investigations recorded'
						: 'No investigations requiring follow-up'}
				description="Only records authorized for your current access are shown."
				actionLabel={filtered ? 'Clear filters' : undefined}
				onAction={filtered ? clear : undefined}
			/>
		{:else}<ol class="space-y-3" aria-label="Investigation history">
				{#each query.data.data.items as item (item.uid)}<li>
						<Card class="gap-3 p-4">
							<h3 class="text-sm font-semibold break-words">{item.test.definition.display}</h3>
							<p class="text-xs text-muted-foreground">
								{item.order_number} · {item.test.definition.code} · {item.test.definition.version}
							</p>
							{#if scope.kind !== 'patient'}<Button
									variant="link"
									class="h-auto justify-start p-0"
									href={resolve('/(protected)/patients/[id]', { id: item.patient.uid }) +
										'?tab=investigations'}
									>{item.patient.display_name} · {item.patient.patient_no}</Button
								>{/if}
							<div class="flex flex-wrap gap-2">
								<Badge variant="secondary">{snakeCaseToSentenceCase(item.status)}</Badge><Badge
									variant={item.priority === 'urgent' ? 'destructive' : 'secondary'}
									>{snakeCaseToSentenceCase(item.priority)}</Badge
								>
								{#if item.report_summary?.reported_critical}<Badge variant="destructive"
										>Reported critical</Badge
									>{/if}{#if item.report_summary?.result_resolution_required}<Badge
										variant="destructive">Resolution required</Badge
									>{/if}{#if item.report_summary?.correction_pending}<Badge variant="secondary"
										>Correction pending</Badge
									>{/if}
							</div>
							<p class="text-sm break-words whitespace-pre-wrap">{item.indication}</p>
							<p class="text-xs text-muted-foreground">
								{item.requester.actor_name} · {encounterDate(
									item.requester.at,
									item.source_branch_timezone
								)} · {item.source_branch_timezone}
							</p>
							{#if item.report_summary?.current_valid_report_uid}<p class="text-sm">
									Released report: {item.report_summary.status ?? 'Status unavailable'} · {item
										.report_summary.any_current_version_reviewed
										? 'Reviewed by a clinician'
										: 'Awaiting clinical review'}{item.report_summary.current_user_reviewed
										? ' · Reviewed by you'
										: ''}
								</p>{/if}
							{#if canReadInvestigationHistory(stores)}<Button
									variant="secondary"
									onclick={() => {
										if (!canReadInvestigationHistory(stores)) return;
										stores.AppStore.toggleModals({
											name: CareModals.INVESTIGATION_CARE_MODAL,
											open: true,
											context: {
												tenantUid: item.tenant_uid,
												branchUid: item.source_branch_uid,
												patientUid: item.patient.uid,
												linkUid: item.patient_tenant_link_uid,
												encounterUid: item.source_encounter_uid,
												orderUid: item.uid,
												session: careSession(stores)
											}
										});
									}}>View order and reports</Button
								>{/if}
							<details class="space-y-2 text-sm">
								<summary class="cursor-pointer">Source and order details</summary>
								<p class="break-all">Branch reference: {item.source_branch_uid}</p>
								<p class="break-all">Encounter reference: {item.source_encounter_uid}</p>
								<p class="whitespace-pre-wrap">
									{item.collection_instructions || 'No additional collection instructions.'}
								</p>
								{#if item.terminal}<p class="whitespace-pre-wrap">
										{item.terminal.reason} · {item.terminal.actor_name} · {encounterDate(
											item.terminal.at,
											item.source_branch_timezone
										)}
									</p>{/if}
							</details>
						</Card>
					</li>{/each}
			</ol>
			{#if total > 10}<div class="flex items-center justify-between gap-2">
					<Button
						variant="secondary"
						disabled={!offset || query.isFetching}
						onclick={() => (offset -= 10)}>Previous</Button
					><span class="text-xs">{offset + 1}–{Math.min(offset + 10, total)} of {total}</span
					><Button
						variant="secondary"
						disabled={offset + 10 >= total || query.isFetching}
						onclick={() => (offset += 10)}>Next</Button
					>
				</div>{/if}{/if}
	</div>
{/if}
