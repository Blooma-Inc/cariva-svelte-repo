<script lang="ts">
	import { untrack, onDestroy } from 'svelte';
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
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
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import InvestigationEditorStore from '$lib/store/investigations/editor.svelte';
	import {
		useInvestigations,
		useInvestigationCatalogue,
		useInvestigationDetail
	} from '$lib/hooks/investigations/use-investigations';
	import { investigations } from '$lib/hooks/investigations/fetch-key-factory';
	import { canCancelInvestigation } from '$lib/utils/investigations';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { useInvestigationCollection } from '$lib/hooks/investigations/use-investigation-collection';
	import { parseError } from '$lib/utils/errorHandler';
	const context = untrack(() => $state.snapshot(stores.AppStore.investigationModal)!);
	const mutation = new InvestigationEditorStore(stores, context);
	const client = useQueryClient();
	const finder = superForm(
		{ search: '' },
		{ SPA: true, validators: zod4Client(z.object({ search: z.string() })) }
	);
	const { form: finderData } = finder;
	const search = $derived($finderData.search);
	let offset = $state(0);
	let selected = $state<InvestigationCatalogueItem | null>(null);
	let replacement = $state<InvestigationOrderItem | null>(null);
	let showReplacements = $state(false);
	let replacementOffset = $state(0);
	const replacements = useInvestigationCollection(
		() => ({
			kind: 'patient',
			tenantUid: context.tenantUid,
			patientUid: context.patientUid,
			linkUid: context.linkUid
		}),
		() => ({ q: '', status: 'not_performed', limit: 10, offset: replacementOffset }),
		() => mutation.allowed && context.mode === 'create' && showReplacements
	);
	let closeRequested = $state(false);
	let selectionError = $state('');
	const debounced = useDebounce(() => search.trim());
	let previousSearch = '';
	$effect(() => {
		if (debounced.value !== previousSearch) {
			previousSearch = debounced.value;
			offset = 0;
		}
	});
	const orders = useInvestigations(
		() => context,
		() => ({ limit: 1, offset: 0 }),
		() => mutation.allowed && context.mode === 'create'
	);
	const detail = useInvestigationDetail(
		() => context,
		() => context.order?.uid ?? '',
		() => mutation.allowed && context.mode === 'cancel'
	);
	const catalogue = useInvestigationCatalogue(
		() => ({ q: debounced.value, limit: 10, offset }),
		() => mutation.allowed && context.mode === 'create' && !mutation.saved
	);
	const eligibility = $derived(orders.data?.data.creation_eligibility);
	const available = $derived(
		context.mode === 'create'
			? !!eligibility?.can_create && !orders.isError && !orders.isFetching
			: !!detail.data &&
					!detail.isError &&
					!detail.isFetching &&
					canCancelInvestigation(stores, context, detail.data.data)
	);
	const locked = $derived(
		!mutation.allowed || mutation.busy || !!mutation.pending || mutation.needsReload || !available
	);
	const schema = z
		.object({
			indication: z.string().trim().max(2000),
			priority: z.enum(['routine', 'urgent']),
			instructions: z.string().trim().max(2000),
			reason: z.string().trim().max(2000)
		})
		.superRefine((value, ctx) => {
			const field = context.mode === 'create' ? 'indication' : 'reason';
			if (!value[field])
				ctx.addIssue({
					code: 'custom',
					path: [field],
					message:
						field === 'reason' ? 'Enter a cancellation reason.' : 'Enter the clinical indication.'
				});
		});
	const form = superForm(
		{ indication: '', priority: 'routine' as 'routine' | 'urgent', instructions: '', reason: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(schema),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || locked) return;
				if (context.mode === 'create') {
					if (replacement && selected?.uid !== replacement.test.uid) {
						selectionError = 'Select the same test as the original order to record a replacement.';
						return;
					}
					if (!selected || !eligibility) {
						selectionError = 'Choose a test from the catalogue.';
						return;
					}
					await submit({
						operation: 'create',
						key: crypto.randomUUID(),
						catalogue: $state.snapshot(selected),
						eligibility: { ...eligibility },
						payload: {
							test_uid: selected.uid,
							replaces_order_uid: replacement?.uid ?? null,
							test_version: selected.definition.version,
							expected_catalogue_revision: selected.revision,
							expected_availability_revision: selected.availability_revision,
							indication: next.data.indication,
							priority: next.data.priority,
							collection_instructions: next.data.instructions || null
						}
					});
				} else if (detail.data)
					await submit({
						operation: 'cancel',
						key: crypto.randomUUID(),
						order: $state.snapshot(detail.data.data),
						payload: { expected_revision: detail.data.data.revision, reason: next.data.reason }
					});
			}
		}
	);
	const { form: data, enhance } = form;
	const dirty = $derived(
		!!replacement ||
			!!selected ||
			!!$data.indication ||
			!!$data.instructions ||
			!!$data.reason ||
			$data.priority !== 'routine'
	);
	onDestroy(() => mutation.clear());
	$effect(() => {
		if (!mutation.allowed) {
			selected = null;
			replacement = null;
			showReplacements = false;
			$data = { indication: '', priority: 'routine', instructions: '', reason: '' };
			mutation.clear();
		}
	});
	async function submit(attempt: InvestigationAttempt | undefined = undefined) {
		const result = await mutation.submit(attempt);
		if (result || mutation.needsReload)
			await Promise.all([
				client.invalidateQueries({ queryKey: investigations.all(context) }),
				client.invalidateQueries({ queryKey: investigations.collections(context.tenantUid) })
			]);
	}
	function close(force = false) {
		if (mutation.busy) return;
		if (!force && !mutation.saved && (dirty || mutation.pending)) {
			closeRequested = true;
			return;
		}
		stores.AppStore.toggleModals({ name: AppModals.INVESTIGATION_MODAL, open: false });
		if (mutation.allowed)
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: context.branchUid,
				encounter_uid: context.encounterUid,
				tab: 'investigations'
			});
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.INVESTIGATION_MODAL} closeModal={() => close()}>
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
			aria-label="Close investigation"
			disabled={mutation.busy}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle
				>{context.mode === 'create' ? 'Order investigation' : 'Cancel investigation'}</SheetTitle
			><SheetDescription>{context.patientName} · {context.encounterNo}</SheetDescription
			></SheetHeader
		>
		<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
			<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
				{#if !mutation.allowed}<EmptyState
						compact
						title="Investigation access unavailable"
						description="Your permission or session changed. Close this view."
					/>
				{:else if mutation.saved}<div role="status" class="space-y-3">
						<h3 class="font-semibold">
							{context.mode === 'create' ? 'Investigation ordered' : 'Order cancelled'}
						</h3>
						<p>{mutation.saved.item.test.definition.display}</p>
						<p>{mutation.saved.item.order_number}</p>
						<p class="text-sm text-muted-foreground">
							Return to the encounter for the latest order state.
						</p>
					</div>
				{:else}
					{#if closeRequested}<p role="alert">
							Discard unsaved changes and close? An unconfirmed request may already have saved.
							Check the order before creating another.
						</p>{/if}
					{#if mutation.error}<p role="alert" class="text-sm text-destructive">
							{mutation.error}
						</p>{/if}
					{#if mutation.pending && !mutation.busy}<p role="status" class="text-sm">
							The save could not be confirmed. Retry the same request to retrieve its result without
							creating a duplicate.
						</p>{/if}
					{#if selectionError}<p role="alert" class="text-sm text-destructive">
							{selectionError}
						</p>{/if}
					{#if context.mode === 'create' ? orders.isPending : detail.isPending}<div
							class="space-y-4"
							aria-label="Loading investigation access"
						>
							<Skeleton class="h-14 w-full" /><Skeleton class="h-24 w-full" /><Skeleton
								class="h-14 w-full"
							/>
						</div>
					{:else if context.mode === 'create' ? orders.isError : detail.isError}<EmptyState
							compact
							kind="error"
							title="Couldn’t check investigation access"
							description={parseError(context.mode === 'create' ? orders.error : detail.error)}
							onAction={() => {
								if (context.mode === 'create') void orders.refetch();
								else void detail.refetch();
							}}
						/>
					{:else if !available && !mutation.pending}<EmptyState
							compact
							title="Action unavailable"
							description={context.mode === 'create'
								? eligibility?.reason ||
									'Ordering requires an eligible clinician and an open encounter.'
								: 'This order can no longer be cancelled. Accepted work must be resolved by the laboratory.'}
						/>
					{:else if context.mode === 'create'}
						<fieldset disabled={locked} class="space-y-4">
							<Button
								type="button"
								variant="secondary"
								onclick={() => (showReplacements = !showReplacements)}
								>{showReplacements
									? 'Hide previous orders'
									: 'Replace a test that was not performed'}</Button
							>
							{#if replacement}<p class="text-sm">
									Replacing {replacement.order_number}: {replacement.test.definition.display}
								</p>
								<Button type="button" variant="secondary" onclick={() => (replacement = null)}
									>Remove replacement link</Button
								>{/if}
							{#if showReplacements}
								{#if replacements.isPending}<Skeleton
										class="h-16 w-full"
									/>{:else if replacements.isError}<EmptyState
										compact
										kind="error"
										title="Couldn’t load previous orders"
										description={parseError(replacements.error)}
										onAction={() => {
											void replacements.refetch();
										}}
									/>{:else if !replacements.data?.data.items.length}<EmptyState
										compact
										title="No previous tests awaiting replacement"
									/>{:else}{#each replacements.data.data.items as previous (previous.uid)}<Button
											type="button"
											variant="secondary"
											class="h-auto whitespace-normal"
											onclick={() => {
												replacement = $state.snapshot(previous);
												selected = null;
												$finderData.search = previous.test.definition.code;
											}}>{previous.order_number} · {previous.test.definition.display}</Button
										>{/each}
									<div class="flex justify-between gap-2">
										<Button
											type="button"
											variant="secondary"
											disabled={!replacementOffset || replacements.isFetching}
											onclick={() => (replacementOffset -= 10)}>Previous orders</Button
										><Button
											type="button"
											variant="secondary"
											disabled={replacementOffset + 10 >= (replacements.data.meta?.total ?? 0) ||
												replacements.isFetching}
											onclick={() => (replacementOffset += 10)}>More orders</Button
										>
									</div>{/if}
							{/if}
							<FormField form={finder} name="search"
								><InputField
									label="Search tests or panels"
									bind:value={$finderData.search}
									maxlength={200}
								/></FormField
							>
							{#if search.trim().length === 1}<p class="text-sm text-muted-foreground">
									Enter at least two characters.
								</p>
							{:else if catalogue.isPending}<div
									aria-label="Loading test catalogue"
									class="space-y-2"
								>
									{#each [0, 1, 2] as row (row)}<Skeleton class="h-14 w-full" />{/each}
								</div>
							{:else if catalogue.isError}<EmptyState
									compact
									kind="error"
									title="Couldn’t load the catalogue"
									description={parseError(catalogue.error)}
									onAction={() => {
										void catalogue.refetch();
									}}
								/>
							{:else if catalogue.data?.data.ready === false}<EmptyState
									compact
									title="No tests configured"
									description="This facility has no enabled investigation offerings."
								/>
							{:else if !catalogue.data?.data.items.length}<EmptyState
									compact
									kind="no-results"
									title="No matching tests"
									onAction={() => {
										$finderData.search = '';
										offset = 0;
									}}
								/>
							{:else}<div class="space-y-2" aria-label="Available tests">
									{#each catalogue.data.data.items as item (item.uid)}<Button
											type="button"
											variant={selected?.uid === item.uid ? 'default' : 'secondary'}
											class="h-auto w-full justify-start text-left whitespace-normal"
											disabled={catalogue.isFetching || search.trim() !== debounced.value}
											onclick={() => {
												selected = $state.snapshot(item);
												selectionError = '';
											}}
											>{item.definition.display} · {item.definition.code}{item.definition
												.experimental
												? ' · Test fixture'
												: ''}</Button
										>{/each}
								</div>
								<div class="flex justify-between gap-2">
									<Button
										type="button"
										variant="secondary"
										disabled={!offset || catalogue.isFetching}
										onclick={() => (offset -= 10)}>Previous</Button
									><Button
										type="button"
										variant="secondary"
										disabled={offset + 10 >= (catalogue.data.meta?.total ?? 0) ||
											catalogue.isFetching}
										onclick={() => (offset += 10)}>Next</Button
									>
								</div>{/if}
							{#if selected}<div class="space-y-2 rounded-lg border p-3">
									<p class="font-semibold">{selected.definition.display}</p>
									<p class="text-sm">
										{selected.definition.code} · Version {selected.definition.version}
									</p>
									{#if selected.definition.experimental}<p class="text-sm">
											Development fixture for testing only.
										</p>{/if}
									<p class="text-sm">
										{selected.definition.collection_instructions ||
											'No catalogue collection instructions.'}
									</p>
									<p class="text-sm">
										Specimen: {selected.definition.specimen_required
											? selected.definition.specimen_types
													?.map((item) => item.display)
													.join(', ') || 'Required'
											: 'Not required'}
									</p>
								</div>{/if}
							<FormField {form} name="indication"
								><TextareaField
									label="Clinical indication"
									rows={3}
									maxlength={2000}
									bind:value={$data.indication}
								/></FormField
							>
							<FormField {form} name="priority"
								><SelectField
									type="single"
									label="Priority"
									placeholder="Select priority"
									selectables={[
										{ value: 'routine', label: 'Routine', enable: true },
										{ value: 'urgent', label: 'Urgent', enable: true }
									]}
									bind:value={$data.priority}
								/></FormField
							>
							<p class="text-sm text-muted-foreground">
								Urgent priority does not send a notification or guarantee a turnaround time.
							</p>
							<FormField {form} name="instructions"
								><TextareaField
									label="Collection instructions (optional)"
									rows={3}
									maxlength={2000}
									bind:value={$data.instructions}
								/></FormField
							>
						</fieldset>
					{:else}<fieldset disabled={locked} class="space-y-4">
							<h3 class="font-semibold">{detail.data?.data.test.definition.display}</h3>
							<p class="text-sm">
								Confirm cancellation of this unaccepted order. The original order and reason will be
								retained.
							</p>
							<FormField {form} name="reason"
								><TextareaField
									label="Cancellation reason"
									rows={4}
									maxlength={2000}
									bind:value={$data.reason}
								/></FormField
							>
						</fieldset>{/if}
				{/if}
			</div>
			<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
				{#if closeRequested && !mutation.saved && mutation.allowed}<Button
						type="button"
						variant="secondary"
						onclick={() => (closeRequested = false)}>Keep working</Button
					><Button
						type="button"
						variant="destructive"
						disabled={mutation.busy}
						onclick={() => close(true)}>Discard changes and close</Button
					>
				{:else if mutation.saved || !mutation.allowed}<Button
						type="button"
						onclick={() => close(true)}>Done</Button
					>
				{:else if mutation.needsReload}<Button
						type="button"
						variant="secondary"
						onclick={() => close(true)}>Close and review orders</Button
					>
				{:else if mutation.pending}<Button
						type="button"
						disabled={mutation.busy}
						onclick={() => {
							void submit();
						}}>Retry same request</Button
					><Button
						type="button"
						variant="secondary"
						disabled={mutation.busy}
						onclick={() => close()}>Close</Button
					>
				{:else}<Button
						type="button"
						variant="secondary"
						disabled={mutation.busy}
						onclick={() => close()}>Back</Button
					><Button
						type="submit"
						variant={context.mode === 'cancel' ? 'destructive' : 'default'}
						disabled={locked || (context.mode === 'create' && !selected)}
						>{context.mode === 'create' ? 'Order investigation' : 'Confirm cancellation'}</Button
					>{/if}
			</div>
		</form>
	</SheetContent>
</SheetModal>
