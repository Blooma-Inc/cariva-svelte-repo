<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { AppModals as CareModals } from '$lib/store/app/modal-types';
	import {
		investigationSession as careSession,
		canReadInvestigationHistory
	} from '$lib/utils/investigations';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { useInvestigations } from '$lib/hooks/investigations/use-investigations';
	import {
		canAccessInvestigations,
		canCancelInvestigation,
		investigationSession
	} from '$lib/utils/investigations';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let { context, writable }: { context: InvestigationModalContext; writable: boolean } = $props();
	let offset = $state(0);
	const query = useInvestigations(
		() => context,
		() => ({ limit: 10, offset })
	);
	const allowed = $derived(canAccessInvestigations(stores, context));
	const canCreate = $derived(
		allowed &&
			writable &&
			canAccessInvestigations(stores, context, 'create') &&
			query.data?.data.creation_eligibility?.can_create &&
			!query.isFetching &&
			!query.isError
	);
	const total = $derived(query.data?.meta?.total ?? 0);
	$effect(() => {
		if (query.isSuccess && offset > 0 && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
	function open(order: InvestigationOrderItem | undefined = undefined) {
		if (order ? !canCancelInvestigation(stores, context, order) : !canCreate) return;
		const next = {
			...context,
			session: investigationSession(stores),
			mode: order ? ('cancel' as const) : ('create' as const),
			order: order ? $state.snapshot(order) : undefined
		};
		stores.AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		stores.AppStore.toggleModals({
			name: AppModals.INVESTIGATION_MODAL,
			open: true,
			context: next
		});
	}
</script>

{#if !allowed}<EmptyState
		compact
		title="Investigation access unavailable"
		description="Your permission or session changed."
	/>
{:else if query.isPending}<div class="space-y-3" aria-label="Loading investigations">
		{#each [0, 1, 2] as row (row)}<Card class="gap-3 p-4"
				><Skeleton class="h-5 w-48" /><Skeleton class="h-5 w-24" /><Skeleton
					class="h-16 w-full"
				/><Skeleton class="h-4 w-40" /></Card
			>{/each}
	</div>
{:else if query.isError}<EmptyState
		compact
		kind="error"
		title="Couldn’t load investigations"
		description={parseError(query.error)}
		onAction={() => {
			void query.refetch();
		}}
	/>
{:else}
	{#if canCreate}<div class="mb-4 flex justify-end">
			<Button onclick={() => open()}>Order investigation</Button>
		</div>{/if}
	{#if !query.data?.data.items.length}<EmptyState
			compact
			title="No investigations ordered"
			description="Tests and panels requested during this visit will appear here."
		/>
	{:else}<ol class="space-y-3" aria-label="Encounter investigations">
			{#each query.data.data.items as item (item.uid)}<li>
					<Card class="gap-3 p-4">
						<h3 class="text-sm font-semibold break-words">{item.test.definition.display}</h3>
						<p class="text-xs text-muted-foreground">
							{item.order_number} · {item.test.definition.code}
						</p>
						<div class="flex flex-wrap gap-2">
							<Badge variant="secondary">{item.status.replaceAll('_', ' ')}</Badge><Badge
								variant={item.priority === 'urgent' ? 'destructive' : 'secondary'}
								>{item.priority}</Badge
							>
						</div>
						<p class="text-sm break-words whitespace-pre-wrap">{item.indication}</p>
						<p class="text-xs text-muted-foreground">
							Ordered by {item.requester.actor_name} · {encounterDate(
								item.requester.at,
								item.source_branch_timezone
							)}
						</p>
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
							<summary class="cursor-pointer">Order details</summary>
							<p class="whitespace-pre-wrap">
								Collection instructions: {item.collection_instructions ||
									item.test.definition.collection_instructions ||
									'None recorded'}
							</p>
							<p>
								Specimen: {item.specimen
									? `${item.specimen.specimen_display} · ${item.specimen.status}`
									: item.test.definition.specimen_required
										? 'Collection required'
										: 'Not required'}
							</p>
							{#if item.accepted}<p>
									Accepted by {item.accepted.actor_name} · {encounterDate(
										item.accepted.at,
										item.source_branch_timezone
									)}
								</p>{/if}
							{#if item.terminal}<p class="whitespace-pre-wrap">
									{item.terminal.reason} · {item.terminal.actor_name} · {encounterDate(
										item.terminal.at,
										item.source_branch_timezone
									)}
								</p>{/if}
							{#if item.report_summary}<p>
									Report: {item.report_summary.status ?? 'Not released'}
								</p>{/if}
						</details>
						{#if canCancelInvestigation(stores, context, item)}<Button
								variant="secondary"
								disabled={query.isFetching}
								onclick={() => open(item)}>Cancel order</Button
							>{/if}
					</Card>
				</li>{/each}
		</ol>{/if}
	{#if total > 10}<div class="mt-4 flex items-center justify-between gap-2">
			<Button
				variant="secondary"
				disabled={!offset || query.isFetching}
				onclick={() => (offset -= 10)}>Previous</Button
			><span class="text-xs">{offset + 1}–{Math.min(offset + 10, total)} of {total}</span><Button
				variant="secondary"
				disabled={offset + 10 >= total || query.isFetching}
				onclick={() => (offset += 10)}>Next</Button
			>
		</div>{/if}
{/if}
