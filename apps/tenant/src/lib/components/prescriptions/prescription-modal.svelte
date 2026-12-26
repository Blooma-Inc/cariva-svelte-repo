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
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { prescriptions } from '$lib/hooks/prescriptions/fetch-key-factory';
	import {
		usePrescription,
		usePrescribingContext
	} from '$lib/hooks/prescriptions/use-prescriptions';
	import {
		canAccessPrescriptions,
		canActOnPrescription,
		prescriptionActions
	} from '$lib/utils/prescriptions';
	import { allergies } from '$lib/hooks/allergies/fetch-key-factory';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { parseError } from '$lib/utils/errorHandler';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import PrescriptionEditorStore from '$lib/store/prescriptions/editor.svelte';
	import PrescribeForm from './prescribe-form.svelte';
	import CorrectionForm from './correction-form.svelte';
	import Content from './prescription-content.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.prescriptionModal)!);
	const mutation = new PrescriptionEditorStore(stores, context);
	const client = useQueryClient();
	let mode = $state(untrack(() => context.mode));
	const prescribing = usePrescribingContext(
		() => context,
		() => mutation.allowed && context.mode === 'create'
	);
	const detail = usePrescription(
		() => context,
		() => context.item?.uid ?? '',
		() => mutation.allowed && context.mode !== 'create'
	);
	const read = $derived(
		context.mode === 'create'
			? {
					data: prescribing.data,
					fetching: prescribing.isFetching,
					pending: prescribing.isPending,
					error: prescribing.error
				}
			: {
					data: detail.data,
					fetching: detail.isFetching,
					pending: detail.isPending,
					error: detail.error
				}
	);
	const item = $derived(detail.data?.data);
	const locked = $derived(
		mutation.busy ||
			!!mutation.pending ||
			mutation.needsReload ||
			read.fetching ||
			!!read.error ||
			(mode !== 'view' &&
				mode !== 'create' &&
				(!item || !canActOnPrescription(stores, context, item, mode)))
	);
	let dirty = $state(false),
		closeRequested = $state(false);
	onDestroy(() => mutation.clear());
	$effect(() => {
		if (!mutation.allowed) {
			mutation.clear();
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
		stores.AppStore.toggleModals({ name: AppModals.PRESCRIPTION_MODAL, open: false });
		if (canAccessPrescriptions(stores, context))
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: context.branchUid,
				encounter_uid: context.encounterUid,
				tab: 'prescriptions'
			});
	}
	async function refresh() {
		if (mutation.pending || mutation.busy) return;
		await Promise.all([
			client.invalidateQueries({ queryKey: prescriptions.all(context) }),
			client.invalidateQueries({ queryKey: allergies.all(context) })
		]);
	}
	async function submit(attempt: PrescriptionAttempt | undefined = undefined) {
		const result = await mutation.submit(attempt);
		if (result || mutation.needsReload || mutation.doseGiven)
			await client.invalidateQueries({ queryKey: prescriptions.all(context) });
		if (mutation.needsAllergyCheck) await refresh();
		if (mutation.needsReload || mutation.lineProblem)
			await client.invalidateQueries({
				queryKey: prescriptions.catalogueAll(context.tenantUid, context.session)
			});
		if (mutation.needsReload) await client.invalidateQueries({ queryKey: allergies.all(context) });
		if (mode === 'cancel' && mutation.doseGiven) {
			mode = 'view';
			dirty = false;
		}
		if (result) {
			dirty = false;
			await client.invalidateQueries({
				queryKey: encounters.all(context.tenantUid, context.branchUid)
			});
		}
	}
	async function save(payload: PrescriptionBatchPayload) {
		if (locked || mode !== 'create') return;
		await submit({ operation: 'create', key: crypto.randomUUID(), payload });
	}
	const available = $derived(
		(['stop', 'cancel', 'entered_in_error'] as const).filter(
			(action) =>
				!!item &&
				!(action === 'cancel' && mutation.doseGiven) &&
				canActOnPrescription(stores, context, item, action)
		)
	);
	function choose(action: PrescriptionAction) {
		mode = action;
		mutation.error = '';
	}
	async function correct(reason: string, confirmed: boolean) {
		if (
			locked ||
			!item ||
			mode === 'view' ||
			mode === 'create' ||
			!canActOnPrescription(stores, context, item, mode)
		)
			return;
		if (prescriptionActions[mode].confirm && !confirmed) return;
		await submit({
			operation: mode,
			key: crypto.randomUUID(),
			item: $state.snapshot(item),
			payload: {
				expected_revision: item.revision,
				reason,
				...(mode === 'cancel' ? { no_administrations_occurred: true as const } : {})
			}
		});
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.PRESCRIPTION_MODAL} closeModal={() => close()}>
	<SheetContent
		showCloseButton={false}
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
		onInteractOutside={(e) => {
			e.preventDefault();
			close();
		}}
		onEscapeKeydown={(e) => {
			e.preventDefault();
			close();
		}}
	>
		<Button
			variant="ghost"
			size="icon-sm"
			class="absolute top-2 right-2 bg-secondary"
			aria-label="Close prescription"
			disabled={mutation.busy}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle
				>{mode === 'create'
					? 'Prescribe medication'
					: mode === 'view'
						? 'Prescription details'
						: prescriptionActions[mode].label}</SheetTitle
			><SheetDescription>{context.patientName} · {context.encounterNo}</SheetDescription
			></SheetHeader
		>
		{#if !mutation.allowed}
			<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<EmptyState
					compact
					title="Prescription access unavailable"
					description="Your session or permissions changed. Close and reopen the encounter."
				/>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button variant="secondary" onclick={() => close(true)}>Close</Button>
			</div>
		{:else if mutation.saved}
			<div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" role="status">
				<h3 class="font-semibold">
					{mutation.saved.replayed
						? 'Original request confirmed'
						: mode === 'create'
							? mutation.saved.items.length === 1
								? 'Prescription recorded'
								: `${mutation.saved.items.length} prescriptions recorded`
							: mode === 'stop'
								? 'Prescription stopped'
								: 'Prescription updated'}
				</h3>
				{#each mutation.saved.items as saved (saved.uid)}<Card class="gap-3 p-4"
						><Content item={saved} timezone={context.timezone} /></Card
					>{/each}
				<p class="text-xs text-muted-foreground">
					Review the encounter list for the latest order status.
				</p>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button onclick={() => close(true)}>Done</Button>
			</div>
		{:else}
			<div class="max-h-[35dvh] shrink-0 space-y-3 overflow-y-auto overscroll-contain empty:hidden">
				{#if closeRequested}<div class="m-4 space-y-3 rounded-xl border p-4">
						<p class="text-sm">
							Unsaved changes will be lost. If a request is unconfirmed, keep working and retry it;
							closing loses its retry key. Check the encounter before creating another order.
						</p>
						<div class="flex flex-wrap justify-end gap-2">
							<Button variant="secondary" onclick={() => (closeRequested = false)}
								>Keep working</Button
							><Button variant="destructive" onclick={() => close(true)}
								>Discard changes and close</Button
							>
						</div>
					</div>{/if}
				{#if read.error && read.data && context.mode === 'create'}<div class="m-4">
						<EmptyState
							compact
							kind="error"
							title="Couldn’t refresh prescribing access"
							description={parseError(read.error)}
							onAction={() => {
								void refresh();
							}}
						/>
					</div>{/if}
				{#if mutation.error}<p role="alert" class="p-4 text-sm text-destructive sm:px-6">
						{mutation.error}
						{#if mutation.doseGiven}{available.includes('stop')
								? 'Stop it instead.'
								: 'Ask a colleague who can stop prescriptions.'}{/if}
					</p>{/if}
				{#if mutation.needsReload}<div class="m-4 space-y-3 rounded-xl border p-4">
						<p class="text-sm">
							Access, allergies or the saved order changed. Copy any draft text you need, then
							reopen from the refreshed encounter to review again.
						</p>
						<Button variant="secondary" onclick={() => close(true)}
							>Close and review prescriptions</Button
						>
					</div>{:else if mutation.pending && !mutation.busy}<div
						class="m-4 space-y-3 rounded-xl border p-4"
					>
						<p class="text-sm">
							The request could not be confirmed. Retry the exact request to retrieve its result
							without applying it twice.
						</p>
						<Button
							onclick={() => {
								void submit();
							}}>Retry request</Button
						>
					</div>{/if}
			</div>
			{#if read.pending}<div
					class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
					aria-label="Loading prescription editor"
				>
					<Skeleton class="h-40 w-full" /><Skeleton class="h-16 w-full" /><Skeleton
						class="h-16 w-full"
					/><Skeleton class="h-24 w-full" />
				</div>
			{:else if read.error && !read.data}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
					<EmptyState
						compact
						kind="error"
						title="Couldn’t load prescribing information"
						description={parseError(read.error)}
						onAction={() => {
							void refresh();
						}}
					/>
				</div>
				<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
					<Button variant="secondary" onclick={() => close()}>Close</Button>
				</div>
			{:else if context.mode === 'create' && prescribing.data}
				{#if !prescribing.data.data.eligibility.can_create && !dirty && !mutation.pending}<div
						class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
					>
						<EmptyState
							compact
							title="Prescribing unavailable"
							description={prescribing.data.data.eligibility.reason
								? snakeCaseToSentenceCase(prescribing.data.data.eligibility.reason)
								: 'This encounter is not eligible for prescribing.'}
						/>
					</div>
					<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
						<Button variant="secondary" onclick={() => close()}>Close</Button>
					</div>
				{:else}<PrescribeForm
						{context}
						prescribing={prescribing.data.data}
						receivedAt={prescribing.data.receivedAt}
						refreshing={read.fetching || !!read.error}
						{locked}
						problem={mutation.lineProblem}
						onRefresh={() => {
							void refresh();
						}}
						onSave={save}
						onCancel={() => close()}
						onDirty={(v) => (dirty = v)}
					/>{/if}
			{:else if item && mode === 'view'}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
					<Content {item} timezone={context.timezone} />
					{#if available.length > 1}<section
							class="mt-4 space-y-2 border-t pt-4 text-sm"
							aria-labelledby="prescription-actions-heading"
						>
							<h3 id="prescription-actions-heading" class="font-semibold">Which action to use</h3>
							<dl class="space-y-2">
								{#each available as action (action)}<div>
										<dt>{prescriptionActions[action].label}</dt>
										<dd class="text-muted-foreground">{prescriptionActions[action].when}</dd>
									</div>{/each}
							</dl>
						</section>{/if}
					{#if read.error}<EmptyState
							compact
							kind="error"
							title="Couldn’t refresh this order"
							description={parseError(read.error)}
							onAction={() => {
								void refresh();
							}}
						/>{/if}
				</div>
				<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
					<Button variant="secondary" onclick={() => close()}>Close</Button
					>{#each available as action (action)}<Button
							variant={action === 'cancel' ? 'secondary' : 'destructive'}
							disabled={locked}
							onclick={() => choose(action)}>{prescriptionActions[action].label}</Button
						>{/each}
				</div>
			{:else if item && mode !== 'view' && mode !== 'create'}<CorrectionForm
					{item}
					{mode}
					{locked}
					onSave={correct}
					onCancel={() => {
						mode = 'view';
						dirty = false;
					}}
					onDirty={(v) => (dirty = v)}
				/>{/if}
		{/if}
	</SheetContent>
</SheetModal>
