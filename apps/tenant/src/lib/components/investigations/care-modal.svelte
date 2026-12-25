<script lang="ts">
	import { untrack, onDestroy } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import X from '@lucide/svelte/icons/x';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { investigations } from '$lib/hooks/investigations/fetch-key-factory';
	import { useInvestigationDetail } from '$lib/hooks/investigations/use-investigations';
	import { useInvestigationReports } from '$lib/hooks/investigations/use-investigation-reports';
	import { canActOnInvestigationCare, investigationCareLabels } from '$lib/utils/investigations';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import InvestigationCareStore from '$lib/store/investigations/care.svelte';
	import ActionForm from './care-action-form.svelte';
	import ReportDetails from './report-details.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.investigationCareModal)!);
	const mutation = new InvestigationCareStore(stores, context);
	const client = useQueryClient();
	const detail = useInvestigationDetail(
		() => context,
		() => context.orderUid,
		() => mutation.allowed
	);
	let offset = $state(0);
	const reports = useInvestigationReports(
		() => context,
		() => ({ limit: 5, offset })
	);
	let action = $state<InvestigationCareAction | null>(null);
	let baseline = $state<InvestigationOrderItem | null>(null);
	let report = $state<InvestigationReportItem | undefined>(undefined);
	let dirty = $state(false);
	let closeRequested = $state(false);
	const locked = $derived(
		!mutation.allowed ||
			mutation.busy ||
			!!mutation.pending ||
			mutation.needsReload ||
			detail.isFetching ||
			detail.isError ||
			reports.isFetching ||
			reports.isError
	);
	onDestroy(() => mutation.clear());
	$effect(() => {
		if (!mutation.allowed) {
			mutation.clear();
			action = null;
			baseline = null;
			report = undefined;
			dirty = false;
			closeRequested = false;
		}
	});
	function close(force = false) {
		if (mutation.busy) return;
		if (!force && (dirty || mutation.pending)) {
			closeRequested = true;
			return;
		}
		stores.AppStore.toggleModals({ name: AppModals.INVESTIGATION_CARE_MODAL, open: false });
	}
	function start(
		next: InvestigationCareAction,
		item: InvestigationReportItem | undefined = undefined
	) {
		if (
			locked ||
			!detail.data ||
			!canActOnInvestigationCare(stores, context, detail.data.data, next, item)
		)
			return;
		mutation.clear();
		baseline = $state.snapshot(detail.data.data);
		report = item ? $state.snapshot(item) : undefined;
		action = next;
		dirty = false;
	}
	function back() {
		if (dirty) {
			closeRequested = true;
			return;
		}
		action = null;
		baseline = null;
		report = undefined;
		mutation.clear();
	}
	async function refresh() {
		await Promise.all([
			client.invalidateQueries({ queryKey: investigations.all(context) }),
			client.invalidateQueries({ queryKey: investigations.collections(context.tenantUid) })
		]);
	}
	async function submit(payload: InvestigationCareAttempt['payload'] | undefined = undefined) {
		if (!mutation.pending && (locked || !action || !baseline || !payload)) return;
		const result = await mutation.submit(
			payload && action && baseline
				? {
						action,
						key: crypto.randomUUID(),
						order: $state.snapshot(baseline),
						report: report ? $state.snapshot(report) : undefined,
						payload
					}
				: undefined
		);
		if (result) {
			client.setQueryData<CarivaServerResp<InvestigationOrderItem>>(
				investigations.detail(context, context.orderUid).keys(context.session),
				(old) => (old ? { ...old, data: result.order } : old)
			);
			action = null;
			baseline = null;
			report = undefined;
			dirty = false;
		}
		if (mutation.invalidCollector)
			await client.invalidateQueries({ queryKey: investigations.collectors(context, {}).keys() });
		if (result || mutation.needsReload) await refresh();
	}
	async function reviewFresh() {
		action = null;
		baseline = null;
		report = undefined;
		dirty = false;
		mutation.clear();
		await refresh();
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.INVESTIGATION_CARE_MODAL} closeModal={() => close()}>
	<SheetContent
		showCloseButton={false}
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
		onInteractOutside={(event) => {
			event.preventDefault();
			close();
		}}
		onEscapeKeydown={(event) => {
			event.preventDefault();
			close();
		}}
	>
		<Button
			variant="ghost"
			size="icon-sm"
			class="absolute top-2 right-2 bg-secondary"
			aria-label="Close investigation details"
			disabled={mutation.busy}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>Investigation details</SheetTitle><SheetDescription
				>{detail.data?.data.patient.display_name ?? 'Patient investigation'} · {detail.data?.data
					.order_number ?? 'Order'}</SheetDescription
			></SheetHeader
		>
		{#if action && baseline && mutation.allowed}<div
				class="flex min-h-0 flex-1 flex-col overflow-hidden"
				class:hidden={closeRequested || !!mutation.pending || mutation.needsReload}
			>
				{#if mutation.error}<p role="alert" class="shrink-0 px-4 pt-3 text-sm text-destructive">
						{mutation.error}
					</p>{/if}
				{#if detail.isError || reports.isError}<div class="shrink-0 p-4">
						<EmptyState
							compact
							kind="error"
							title="Couldn’t refresh investigation access"
							description="Your draft is retained. Refresh access before saving."
							onAction={() => {
								void refresh();
							}}
						/>
					</div>{/if}
				<ActionForm
					{context}
					{action}
					order={baseline}
					{report}
					{locked}
					onSave={submit}
					onCancel={back}
					onDirty={(value) => (dirty = value)}
				/>
			</div>{/if}
		{#if closeRequested}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<p>
					Unsaved changes will be lost. An unconfirmed request may already have saved; check the
					order before starting again.
				</p>
			</div>
			<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
				<Button variant="secondary" onclick={() => (closeRequested = false)}>Keep working</Button
				><Button variant="destructive" onclick={() => close(true)}>Discard changes and close</Button
				>
			</div>
		{:else if !mutation.allowed}<div class="min-h-0 flex-1 overflow-y-auto p-4">
				<EmptyState
					compact
					title="Investigation access unavailable"
					description="Your session or permission changed."
				/>
			</div>
			<div class="shrink-0 border-t p-4"><Button onclick={() => close(true)}>Close</Button></div>
		{:else if mutation.pending || mutation.needsReload}<div
				class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
			>
				<p role="alert">{mutation.error}</p>
				<p>
					{mutation.busy
						? 'Saving…'
						: mutation.pending
							? 'The save could not be confirmed. Retry the exact request to retrieve its result without duplicating the action.'
							: 'The order or report changed. Refresh and review before making another change.'}
				</p>
			</div>
			<div class="flex shrink-0 justify-end gap-2 border-t p-4 sm:p-6">
				<Button variant="secondary" disabled={mutation.busy} onclick={() => close()}>Close</Button
				>{#if mutation.pending}<Button
						disabled={mutation.busy}
						onclick={() => {
							void submit();
						}}>Retry same request</Button
					>{:else}<Button
						onclick={() => {
							void reviewFresh();
						}}>Discard draft and refresh</Button
					>{/if}
			</div>
		{:else if !action || !baseline}
			<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
				{#if mutation.saved}<p role="status" class="rounded-lg border p-3 text-sm">
						{detail.isFetching || reports.isFetching
							? 'Action saved. Refreshing the order and reports.'
							: 'Action saved. The latest order and reports are shown below.'}
					</p>{/if}
				{#if detail.isPending}<div class="space-y-3" aria-label="Loading investigation details">
						<Skeleton class="h-5 w-48" /><Skeleton class="h-5 w-32" /><Skeleton
							class="h-24 w-full"
						/>
					</div>
				{:else if detail.isError}<EmptyState
						compact
						kind="error"
						title="Couldn’t load the order"
						description={parseError(detail.error)}
						onAction={() => {
							void detail.refetch();
						}}
					/>
				{:else if detail.data}{@const order = detail.data.data}
					<section class="space-y-3">
						<h3 class="font-semibold">{order.test.definition.display}</h3>
						<Badge variant="secondary">{order.status.replaceAll('_', ' ')}</Badge>
						<p class="text-sm whitespace-pre-wrap">{order.indication}</p>
						<p class="text-xs text-muted-foreground">
							Requested by {order.requester.actor_name} · {encounterDate(
								order.requester.at,
								order.source_branch_timezone
							)}
						</p>
						{#if order.specimen}<p class="text-sm">
								{order.specimen.specimen_display} · {order.specimen.status} · Collected by {order
									.specimen.collector_name} at {encounterDate(
									order.specimen.collected_at,
									order.source_branch_timezone
								)}{order.specimen.recorder_uid === order.specimen.collector_uid
									? ''
									: ` · Recorded by ${order.specimen.recorder_name}`}
							</p>{/if}
						{#if order.terminal}<p class="text-sm whitespace-pre-wrap">
								{order.terminal.reason} · {order.terminal.actor_name} · {encounterDate(
									order.terminal.at,
									order.source_branch_timezone
								)}
							</p>{/if}
						<div class="flex flex-wrap gap-2">
							{#each ['accept', 'collect', 'not_performed', 'draft_create'] as value (value)}{@const next =
									value as InvestigationCareAction}{#if canActOnInvestigationCare(stores, context, order, next)}<Button
										variant="secondary"
										disabled={locked}
										onclick={() => start(next)}>{investigationCareLabels[next]}</Button
									>{/if}{/each}
						</div>
					</section>{/if}
				<section class="space-y-3">
					<h3 class="font-semibold">Reports and retained versions</h3>
					{#if reports.isPending}<div class="space-y-3" aria-label="Loading investigation reports">
							<Skeleton class="h-6 w-40" /><Skeleton class="h-32 w-full" /><Skeleton
								class="h-9 w-28"
							/>
						</div>
					{:else if reports.isError}<EmptyState
							compact
							kind="error"
							title="Couldn’t load reports"
							description={parseError(reports.error)}
							onAction={() => {
								void reports.refetch();
							}}
						/>
					{:else if !reports.data?.data.length}<EmptyState
							compact
							title="No reports available"
							description="No report versions are available for your current access. This does not indicate normal results."
						/>
					{:else}{#each reports.data.data as item (item.uid)}<ReportDetails
								report={item}
								timezone={detail.data?.data.source_branch_timezone ?? ''}
							/>{#if detail.data}<div class="flex flex-wrap gap-2">
									{#each ['draft_update', 'report_release', 'report_correct', 'report_withdraw', 'report_review'] as value (value)}{@const next =
											value as InvestigationCareAction}{#if canActOnInvestigationCare(stores, context, detail.data.data, next, item)}<Button
												variant={next === 'report_withdraw' ? 'destructive' : 'secondary'}
												disabled={locked}
												onclick={() => start(next, item)}>{investigationCareLabels[next]}</Button
											>{/if}{/each}
								</div>{/if}{/each}
						{#if (reports.data.meta?.total ?? 0) > 5}<div
								class="flex items-center justify-between gap-2"
							>
								<Button
									variant="secondary"
									disabled={!offset || reports.isFetching}
									onclick={() => (offset -= 5)}>Newer versions</Button
								><span class="text-xs"
									>{offset + 1}–{Math.min(offset + 5, reports.data.meta?.total ?? 0)} of {reports
										.data.meta?.total}</span
								><Button
									variant="secondary"
									disabled={offset + 5 >= (reports.data.meta?.total ?? 0) || reports.isFetching}
									onclick={() => (offset += 5)}>Older versions</Button
								>
							</div>{/if}
					{/if}
				</section>
			</div>
			<div class="flex shrink-0 justify-end gap-2 border-t p-4 sm:p-6">
				<Button variant="secondary" onclick={() => close()}>Close</Button><Button
					variant="secondary"
					disabled={detail.isFetching || reports.isFetching}
					onclick={() => {
						void refresh();
					}}>Refresh</Button
				>
			</div>
		{/if}
	</SheetContent>
</SheetModal>
