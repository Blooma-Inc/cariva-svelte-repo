<script lang="ts">
	import { untrack } from 'svelte';
	import PillIcon from '@lucide/svelte/icons/pill';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card, CardHeader } from '@cariva/ui/components/ui/card/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useClock } from '$lib/hooks/app/use-clock.svelte';
	import { useDoseRound } from '$lib/hooks/doses/use-dose-round';
	import { useFetchWards } from '$lib/hooks/facility/use-fetch-wards';
	import { noteActor } from '$lib/utils/clinical-notes';
	import { canRecordDoses, clockTime, doseDay, doseSession } from '$lib/utils/doses';
	import {
		byBed,
		doseKey,
		doseStates,
		groupByStay,
		periodLabel,
		roundPeriods,
		type RoundPeriod
	} from '$lib/utils/round';
	import RoundAsNeeded from './round-as-needed.svelte';
	import RoundPatient from './round-patient.svelte';
	let { context }: { context: AppointmentBranchContext } = $props();
	const scope = $derived<DoseScope>({
		tenantUid: stores.AppStore.currentTenant.uid ?? '',
		branchUid: context.branch_uid
	});
	const timezone = $derived(context.timezone);
	const wardKey = $derived(`round-ward:${noteActor(stores)}:${context.branch_uid}`);
	function savedWard() {
		try {
			return localStorage.getItem(wardKey) ?? '';
		} catch {
			return '';
		}
	}
	let ward = $state(untrack(savedWard));
	let doseState = $state('');
	let period = $state<RoundPeriod>('now');
	const clock = useClock();
	const today = $derived(doseDay(new Date(clock.value).toISOString(), timezone));
	const canReadWards = $derived(stores.PermissionStore.can(PERMISSIONS.WARDS_READ));
	const wards = useFetchWards(
		() => context.branch_uid,
		() => canReadWards
	);
	const wardUid = $derived(canReadWards ? ward : '');
	const wardName = $derived(
		wardUid ? (wards.data?.find(({ uid }) => uid === wardUid)?.name ?? 'One ward') : 'All wards'
	);
	function setWard(value: unknown) {
		ward = typeof value === 'string' ? value : '';
		try {
			localStorage.setItem(wardKey, ward);
		} catch {
			return;
		}
	}
	$effect(() => {
		if (ward && wards.data && !wards.data.some(({ uid }) => uid === ward)) setWard('');
	});
	const query = useDoseRound(
		() => scope,
		() => ({ ward: wardUid, period, timezone })
	);
	const scheduled = $derived(query.data?.scheduled ?? []);
	const stays = $derived(
		groupByStay(scheduled.filter((item) => !doseState || item.state === doseState))
	);
	const asNeeded = $derived(doseState ? [] : [...(query.data?.asNeeded ?? [])].sort(byBed));
	const count = (name: string) => scheduled.filter((item) => item.state === name).length;
	const counts = $derived({
		overdue: count('overdue'),
		due: count('due'),
		upcoming: count('upcoming')
	});
	const periods = $derived(
		clock.value
			? Object.keys(roundPeriods).map((value) => ({
					value,
					label: periodLabel(value as RoundPeriod, timezone)
				}))
			: []
	);
	const checked = $derived(
		query.dataUpdatedAt ? clockTime(new Date(query.dataUpdatedAt).toISOString(), timezone) : ''
	);
	const canRecord = $derived(canRecordDoses(stores, scope));
	const mayRecord = (item: DoseItem) => canRecord && item.allowed_actions.includes('record');
	function record(item: DoseItem, outcome: DoseOutcome) {
		if (mayRecord(item))
			stores.AppStore.toggleModals({
				name: AppModals.DOSE_MODAL,
				open: true,
				context: { ...scope, timezone, session: doseSession(stores), outcome, item }
			});
	}
</script>

<section class="flex min-w-0 flex-col gap-4">
	<Card class="overflow-hidden bg-primary text-white!">
		<CardHeader>
			<div class="flex items-center gap-3">
				<div class="rounded-lg bg-white/25 p-3"><PillIcon class="size-6" aria-hidden="true" /></div>
				<div>
					<Heading level="h1">Medication round</Heading>
					<Paragraph>{context.branch_name} · {wardName}</Paragraph>
				</div>
			</div>
		</CardHeader>
	</Card>
	<div class="flex flex-wrap items-center gap-2">
		{#if canReadWards}<FilterChip
				label="Ward"
				value={ward || null}
				options={(wards.data ?? []).map(({ uid, name }) => ({ value: uid, label: name }))}
				labels={{
					noResults: wards.isError
						? 'Couldn’t load wards. Refresh the page to try again.'
						: wards.isPending
							? 'Loading wards…'
							: 'No matching wards.'
				}}
				onValueChange={setWard}
			/>{/if}
		<FilterChip
			label="State"
			value={doseState || null}
			options={Object.entries(doseStates).map(([value, label]) => ({ value, label }))}
			onValueChange={(value) => (doseState = typeof value === 'string' ? value : '')}
		/>
		<FilterChip
			label="Time"
			value={period}
			options={periods}
			onValueChange={(value) => (period = (value as RoundPeriod) || 'now')}
		/>
	</div>
	{#if query.isError && query.data}<Card class="gap-3 p-4" role="alert">
			<div class="flex gap-3">
				<TriangleAlert class="size-5 shrink-0 text-destructive" aria-hidden="true" />
				<div>
					<p class="font-semibold">This list may be out of date</p>
					<p>Last updated {checked}. We are trying again.</p>
				</div>
			</div>
			<Button
				class="w-fit"
				variant="secondary"
				isLoading={query.isFetching}
				onclick={() => void query.refetch()}>Try again</Button
			>
		</Card>{/if}
	{#if query.data}
		<div class="flex flex-wrap items-center gap-2">
			{#if counts.overdue}<Badge variant="destructive">{counts.overdue} overdue</Badge>{/if}
			{#if counts.due}<Badge variant="warning">{counts.due} due now</Badge>{/if}
			{#if counts.upcoming}<Badge variant="outline">{counts.upcoming} upcoming</Badge>{/if}
			<Button
				class="ml-auto"
				variant="ghost"
				aria-label={`Updated ${checked}. Refresh the list`}
				disabled={query.isFetching}
				onclick={() => void query.refetch()}
				><RefreshCw
					class={['size-4', query.isFetching && 'animate-spin']}
					aria-hidden="true"
				/>Updated {checked}</Button
			>
		</div>
		{#each stays as items (items[0].admission_uid)}<RoundPatient
				{items}
				{scope}
				{timezone}
				{today}
				showWard={!wardUid}
				canRecord={mayRecord}
				onRecord={record}
			/>
		{:else}<EmptyState
				bordered
				kind={doseState ? 'no-results' : 'empty'}
				title={doseState
					? 'No matching doses'
					: `No doses due from ${periodLabel(period, timezone)}`}
				description={doseState
					? 'Doses in another state may still be due.'
					: `${wardName}, checked at ${checked}. Older doses with no record would still show here.`}
				actionLabel={doseState ? 'Show every state' : undefined}
				onAction={doseState ? () => (doseState = '') : undefined}
			/>{/each}
		{#if asNeeded.length}<Heading level="h2">When needed</Heading>
			{#each asNeeded as item (doseKey(item))}<RoundAsNeeded
					{item}
					{scope}
					{timezone}
					{today}
					showWard={!wardUid}
					clock={clock.value}
					canRecord={mayRecord(item)}
					onRecord={record}
				/>{/each}{/if}
	{:else if query.isError}<EmptyState
			bordered
			kind="error"
			title="Couldn’t load the doses"
			description="There may be doses due. Do not assume there are none."
			onAction={() => void query.refetch()}
		/>
	{:else}<div class="space-y-4" role="status" aria-label="Loading doses">
			{#each [0, 1] as row (row)}<Card class="gap-4 p-4"
					><Skeleton class="h-6 w-20" /><Skeleton class="h-6 w-40" /><Skeleton
						class="h-11 w-full"
					/><Skeleton class="h-11 w-full" /></Card
				>{/each}
		</div>{/if}
</section>
