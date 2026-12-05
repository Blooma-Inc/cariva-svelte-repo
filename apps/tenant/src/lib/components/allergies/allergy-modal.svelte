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
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import AllergyEditorStore from '$lib/store/allergies/editor.svelte';
	import { useAllergies, useAllergyDetail } from '$lib/hooks/allergies/use-allergies';
	import { allergies } from '$lib/hooks/allergies/fetch-key-factory';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { allergyPatch, assessmentLabels } from '$lib/utils/allergies';
	import { parseError } from '$lib/utils/errorHandler';
	import RiskForm from './risk-form.svelte';
	import ReviewForm from './review-form.svelte';
	import CorrectionForm from './correction-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.allergyModal)!);
	const mutation = new AllergyEditorStore(stores, context);
	const client = useQueryClient();
	const list = useAllergies(
		() => context,
		() => ({ limit: 1, offset: 0 }),
		() => mutation.allowed
	);
	const detail = useAllergyDetail(
		() => context,
		() => context.item?.uid ?? '',
		() => mutation.allowed && !!context.item
	);
	const encounter = useEncounterRead<EncounterDetailItem>(
		() => context.branchUid,
		'detail',
		() => ({}),
		() => context.encounterUid,
		() => mutation.allowed
	);
	let baseline = $state<{ item?: AllergyItem; summary: AllergySummary } | null>(null);
	let dirty = $state(false),
		closeRequested = $state(false);
	const queryStates = $derived(
		[list, encounter, ...(context.item ? [detail] : [])].map((query) => ({
			data: query.data,
			pending: query.isPending,
			fetching: query.isFetching,
			error: query.error
		}))
	);
	const writable = $derived(
		encounter.data?.data.status === 'in_progress' &&
			encounter.data.data.patient_uid === context.patientUid &&
			encounter.data.data.patient_tenant_link_uid === context.linkUid
	);
	const stale = $derived(
		!!baseline &&
			(baseline.summary.list_revision !== list.data?.data.summary.list_revision ||
				(!!baseline.item && baseline.item.revision !== detail.data?.data.revision))
	);
	const failed = $derived(queryStates.some((query) => !!query.error));
	const fetching = $derived(queryStates.some((query) => query.fetching));
	const locked = $derived(
		!mutation.allowed ||
			mutation.busy ||
			!!mutation.pending ||
			mutation.needsReload ||
			!writable ||
			stale ||
			fetching ||
			failed
	);
	$effect(() => {
		if (
			!baseline &&
			mutation.allowed &&
			!fetching &&
			!failed &&
			list.data &&
			encounter.data &&
			(!context.item || detail.data)
		)
			baseline = {
				summary: $state.snapshot(list.data.data.summary),
				...(detail.data ? { item: $state.snapshot(detail.data.data) } : {})
			};
	});
	$effect(() => {
		if (!mutation.allowed) {
			mutation.clear();
			baseline = null;
			dirty = false;
			closeRequested = false;
		}
	});
	onDestroy(() => mutation.clear());
	function close(force = false) {
		if (mutation.busy) return;
		if (!force && (dirty || mutation.pending)) {
			closeRequested = true;
			return;
		}
		stores.AppStore.toggleModals({ name: AppModals.ALLERGY_MODAL, open: false });
		if (mutation.allowed)
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: context.branchUid,
				encounter_uid: context.encounterUid,
				tab: 'allergies'
			});
	}
	async function refresh() {
		await Promise.all([
			client.invalidateQueries({ queryKey: allergies.all(context) }),
			client.invalidateQueries({ queryKey: encounters.all(context.tenantUid, context.branchUid) })
		]);
	}
	async function submit(attempt: AllergyAttempt | undefined = undefined) {
		const result = await mutation.submit(attempt);
		if (result) dirty = false;
		if (result || mutation.needsReload) await refresh();
	}
	async function saveRisk(payload: Omit<CreateAllergy, 'expected_list_revision'>, reason: string) {
		if (locked || !baseline) return;
		if (context.mode === 'create')
			await submit({
				operation: 'create',
				payload: { ...payload, expected_list_revision: baseline.summary.list_revision },
				key: crypto.randomUUID()
			});
		else if (baseline.item)
			await submit({
				operation: 'update',
				item: baseline.item,
				payload: allergyPatch(payload, baseline.item, baseline.summary.list_revision, reason)
			});
	}
	async function saveReview(payload: Omit<ReviewAllergies, 'expected_list_revision'>) {
		if (locked || !baseline) return;
		await submit({
			operation: 'review',
			payload: { ...payload, expected_list_revision: baseline.summary.list_revision },
			key: crypto.randomUUID()
		});
	}
	async function correct(reason: string) {
		if (locked || !baseline?.item) return;
		await submit({
			operation: 'entered_in_error',
			item: baseline.item,
			payload: {
				reason,
				expected_list_revision: baseline.summary.list_revision,
				expected_revision: baseline.item.revision
			}
		});
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.ALLERGY_MODAL} closeModal={() => close()}>
	<SheetContent
		showCloseButton={false}
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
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
			aria-label="Close allergy editor"
			disabled={mutation.busy}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle
				>{context.mode === 'create'
					? 'Record allergy risk'
					: context.mode === 'update'
						? 'Edit allergy risk'
						: context.mode === 'review'
							? 'Review allergy list'
							: 'Mark allergy entered in error'}</SheetTitle
			><SheetDescription>{context.patientName} · {context.encounterNo}</SheetDescription
			></SheetHeader
		>
		{#if !mutation.allowed}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<EmptyState
					compact
					title="Allergy access unavailable"
					description="Your session or permissions changed. Close and reopen the encounter."
				/>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button variant="secondary" onclick={() => close(true)}>Close</Button>
			</div>
		{:else if mutation.saved}<div
				class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
				role="status"
			>
				<h3 class="font-semibold">
					{context.mode === 'review'
						? 'Allergy review recorded'
						: context.mode === 'entered_in_error'
							? 'Entry marked entered in error'
							: 'Allergy risk saved'}
				</h3>
				<p class="break-words">
					{mutation.saved.item?.substance ??
						(mutation.saved.review?.finding ? assessmentLabels[mutation.saved.review.finding] : '')}
				</p>
				<p class="text-sm text-muted-foreground">
					{mutation.saved.replayed
						? 'The original save was retrieved without recording a duplicate. '
						: ''}Return to the encounter to review the latest patient list.
				</p>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button onclick={() => close(true)}>Done</Button>
			</div>
		{:else}
			<div class="max-h-[40dvh] shrink-0 space-y-3 overflow-y-auto overscroll-contain empty:hidden">
				{#if closeRequested}<div class="m-4 space-y-3 rounded-xl border p-4">
						<h3 class="font-semibold">Close this allergy editor?</h3>
						<p class="text-sm">
							Unsaved changes will be lost. If a save was unconfirmed, review the patient list
							before recording it again.
						</p>
						<div class="flex flex-wrap justify-end gap-2">
							<Button variant="secondary" onclick={() => (closeRequested = false)}
								>Keep working</Button
							><Button variant="destructive" onclick={() => close(true)}
								>Discard changes and close</Button
							>
						</div>
					</div>{/if}
				{#if mutation.error}<p role="alert" class="px-4 pt-4 text-sm text-destructive sm:px-6">
						{mutation.error}
					</p>{/if}
				{#if mutation.needsReload || (baseline && (stale || !writable))}<div
						class="m-4 space-y-3 rounded-xl border p-4"
						role="alert"
					>
						<p class="text-sm">
							The allergy list or encounter changed. Copy any draft text you need, then close and
							review the current records before editing again.
						</p>
						<Button variant="secondary" onclick={() => close(true)}>Close and review</Button>
					</div>
				{:else if mutation.pending && !mutation.busy}<div
						class="m-4 space-y-3 rounded-xl border p-4"
					>
						<p class="text-sm">
							The save could not be confirmed. Retry the exact request to retrieve its result
							without recording a duplicate.
						</p>
						<Button
							onclick={() => {
								void submit();
							}}>Retry save</Button
						>
					</div>{/if}
				{#if failed && baseline}<p role="alert" class="px-4 pt-4 text-sm text-destructive sm:px-6">
						Couldn’t refresh access. Your draft is retained. Close and review before saving.
					</p>{/if}
			</div>
			{#if !baseline}
				<div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
					{#if failed}<EmptyState
							compact
							kind="error"
							title="Couldn’t load allergy editor"
							description={parseError(list.error || detail.error || encounter.error)}
							onAction={() => {
								void Promise.all([
									list.refetch(),
									encounter.refetch(),
									...(context.item ? [detail.refetch()] : [])
								]);
							}}
						/>
					{:else}<div aria-label="Loading allergy editor">
							<Skeleton class="mb-4 h-16 w-full" /><Skeleton class="mb-4 h-16 w-full" /><Skeleton
								class="h-32 w-full"
							/>
						</div>{/if}
				</div>
			{:else if (!writable && !dirty && !mutation.pending) || baseline.item?.verification_status === 'entered-in-error'}<div
					class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
				>
					<EmptyState
						compact
						title="Allergy editing unavailable"
						description="New changes require an open encounter. Entered-in-error entries cannot be edited."
					/>
				</div>
				<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
					<Button variant="secondary" onclick={() => close()}>Close</Button>
				</div>
			{:else if context.mode === 'review'}<ReviewForm
					scope={context}
					summary={baseline.summary}
					timezone={context.timezone}
					{locked}
					onSave={saveReview}
					onCancel={() => close()}
					onDirty={(value) => (dirty = value)}
				/>
			{:else if context.mode === 'entered_in_error' && baseline.item}<CorrectionForm
					item={baseline.item}
					{locked}
					onSave={correct}
					onCancel={() => close()}
					onDirty={(value) => (dirty = value)}
				/>
			{:else}<RiskForm
					item={baseline.item}
					{locked}
					onSave={saveRisk}
					onCancel={() => close()}
					onDirty={(value) => (dirty = value)}
				/>{/if}
		{/if}
	</SheetContent>
</SheetModal>
