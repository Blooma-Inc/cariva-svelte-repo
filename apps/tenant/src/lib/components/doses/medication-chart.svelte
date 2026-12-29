<script lang="ts">
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { doses } from '$lib/hooks/doses/fetch-key-factory';
	import {
		useMedicationOptions,
		usePrescriptions
	} from '$lib/hooks/prescriptions/use-prescriptions';
	import {
		canCorrectDose,
		canReadDoseRecords,
		clockTime,
		dayLabel,
		doseAmount,
		doseMoment,
		doseSession,
		doseSlot,
		groupDoseRecords,
		outcomeLabel
	} from '$lib/utils/doses';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import {
		canAccessPrescriptions,
		medicationName,
		prescriptionLabel
	} from '$lib/utils/prescriptions';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import { DoseRecordSchema } from '$lib/validators/doses';
	import OutcomeBadge from './outcome-badge.svelte';
	let { scope, patientNo }: { scope: PrescriptionContext; patientNo: string } = $props();
	const timezone = $derived(scope.timezone);
	const query = useSelectPages<DoseRecord>(
		() => doses.records(scope, scope.encounterUid),
		() => canReadDoseRecords(stores, scope),
		(item) =>
			DoseRecordSchema.safeParse(item).success && item.patient_tenant_link_uid === scope.linkUid
	);
	const groups = $derived(
		groupDoseRecords(query.data?.pages.flatMap((page) => page.data) ?? [], timezone)
	);
	const orders = usePrescriptions(
		() => scope,
		() => ({ limit: 100, offset: 0 }),
		() => canAccessPrescriptions(stores, scope)
	);
	const statuses = $derived(
		new Map(
			orders.data?.data.items.map((order) => [
				order.uid,
				order.status !== 'prescribed' && order.status_changed_at
					? `${prescriptionLabel(order.status)} ${encounterDate(order.status_changed_at, timezone)}`
					: prescriptionLabel(order.status)
			])
		)
	);
	const options = useMedicationOptions(() => true);
	function reason(item: DoseRecord) {
		if (!item.reason_code) return item.note ?? '';
		const label =
			options.data?.data.administration_reasons?.[item.outcome]?.find(
				(option) => option.code === item.reason_code
			)?.display ?? snakeCaseToSentenceCase(item.reason_code);
		return item.note ? `${label}. ${item.note}` : label;
	}
	function correct(item: DoseRecord) {
		if (canCorrectDose(stores, scope, item))
			stores.AppStore.toggleModals({
				name: AppModals.DOSE_CORRECTION_MODAL,
				open: true,
				context: {
					tenantUid: scope.tenantUid,
					branchUid: scope.branchUid,
					patientUid: scope.patientUid,
					patientName: scope.patientName,
					patientNo,
					timezone,
					session: doseSession(stores),
					item
				}
			});
	}
</script>

{#snippet entry(item: DoseRecord, day: string)}
	{@const wrong = item.status === 'entered_in_error'}
	<li class="space-y-2 p-4">
		<div class={['space-y-2', wrong && 'line-through']}>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span class="text-base font-semibold tabular-nums"
					>{clockTime(doseSlot(item), timezone)}</span
				><OutcomeBadge outcome={item.outcome} /><span class="font-medium">{doseAmount(item)}</span>
			</div>
			<p class="text-muted-foreground">
				{item.performer_name}{item.is_late_entry
					? ''
					: ` · ${doseMoment(item.occurred_at, timezone, day)}`}
			</p>
			{#if item.is_late_entry}<p>
					{outcomeLabel(item.outcome)}
					{doseMoment(item.occurred_at, timezone, day)}, entered {doseMoment(
						item.recorded_at,
						timezone,
						day
					)}
				</p>{/if}
			{#if reason(item)}<p class="break-words whitespace-pre-wrap">Reason: {reason(item)}</p>{/if}
		</div>
		{#if wrong}<div class="space-y-1 rounded-lg border p-3">
				<p class="font-semibold">Entered in error</p>
				<p class="break-words whitespace-pre-wrap">{item.status_reason}</p>
				<p class="text-muted-foreground">
					Marked by {item.status_changed_by_name ?? 'staff member not known'}{item.status_changed_at
						? `, ${encounterDate(item.status_changed_at, timezone)}`
						: ''}
				</p>
			</div>
		{:else if canCorrectDose(stores, scope, item)}<Button
				variant="outline"
				aria-label={`Correct entry for ${medicationName(item.medication)}, ${encounterDate(doseSlot(item), timezone)}`}
				onclick={() => correct(item)}>Correct entry</Button
			>{/if}
	</li>
{/snippet}

{#if !canReadDoseRecords(stores, scope)}<EmptyState
		compact
		title="Medication chart unavailable"
		description="Your permission or session changed."
	/>
{:else if query.isPending}<div
		class="space-y-4"
		role="status"
		aria-label="Loading medication chart"
	>
		{#each [0, 1] as row (row)}<Card class="gap-3 p-4"
				><Skeleton class="h-6 w-48" /><Skeleton class="h-4 w-36" /><Skeleton
					class="h-16 w-full"
				/><Skeleton class="h-16 w-full" /></Card
			>{/each}
	</div>
{:else}
	{#if query.isError}<EmptyState
			compact
			bordered
			kind="error"
			title={groups.length ? 'This chart may be out of date' : 'Couldn’t load the medication chart'}
			description="Doses may have been given. Do not rely on this page until it loads."
			onAction={() => void query.refetch()}
			class="mb-4"
		/>{/if}
	{#if groups.length}
		<p class="mb-4 text-muted-foreground">Newest first. All times use {timezone}.</p>
		<div class="space-y-4">
			{#each groups as { uid, latest, days } (uid)}<Card class="gap-0 p-0">
					<div class="space-y-1 border-b p-4">
						<h3 class="text-base font-semibold break-words">{medicationName(latest.medication)}</h3>
						<p class="break-words">{latest.ordered_dose.dosage_text}</p>
						{#if statuses.has(uid)}<Badge variant="secondary">{statuses.get(uid)}</Badge>{/if}
					</div>
					{#each days as { day, records } (day)}
						<h4 class="bg-primary/5 px-4 py-2 font-semibold">{dayLabel(day, timezone)}</h4>
						<ul class="divide-y">
							{#each records as item (item.uid)}{@render entry(item, day)}{/each}
						</ul>
					{/each}
				</Card>{/each}
		</div>
		{#if query.hasNextPage}<div class="mt-4 space-y-2">
				<p class="text-muted-foreground">Older doses are not shown yet.</p>
				<Button
					variant="secondary"
					disabled={query.isFetching}
					onclick={() => void query.fetchNextPage()}>Show older doses</Button
				>
			</div>{/if}
	{:else if !query.isError}<EmptyState
			compact
			bordered
			title="No doses recorded yet"
			description="Doses recorded on the medication round appear here."
		/>{/if}
{/if}
