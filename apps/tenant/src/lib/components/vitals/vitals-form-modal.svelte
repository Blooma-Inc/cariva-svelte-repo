<script lang="ts">
	import { untrack, onDestroy } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { vitals } from '$lib/hooks/vitals/fetch-key-factory';
	import { canAccessVitals } from '$lib/utils/vitals';
	import VitalsRecordingStore from '$lib/store/vitals/recording.svelte';
	import VitalsForm from './vitals-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.vitalsFormModal)!);
	const mutation = new VitalsRecordingStore(stores, context, context.session);
	const client = useQueryClient();
	onDestroy(() => mutation.clear());
	$effect(() => {
		if (!mutation.allowed) mutation.clear();
	});
	function close() {
		if (!mutation.busy)
			stores.AppStore.toggleModals({ name: AppModals.VITALS_FORM_MODAL, open: false });
	}
	async function save(payload: RecordVitalsPayload | undefined = undefined) {
		const receipt = await mutation.save(payload);
		if (receipt)
			await Promise.all([
				client.invalidateQueries({ queryKey: vitals.all(context) }),
				client.invalidateQueries({
					queryKey: vitals.patientAll(context.tenantUid, context.patientUid)
				})
			]);
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.VITALS_FORM_MODAL} closeModal={close}>
	<SheetContent
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
		onInteractOutside={(e) => {
			if (mutation.busy) e.preventDefault();
		}}
		onEscapeKeydown={(e) => {
			if (mutation.busy) e.preventDefault();
		}}
	>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>Record vitals</SheetTitle><SheetDescription
				>{context.patientName} · {context.encounterNo}</SheetDescription
			></SheetHeader
		>
		{#if !mutation.allowed}
			<EmptyState
				compact
				title="Recording unavailable"
				description="Your session or permission changed. Close this form and reopen the encounter."
			/>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button variant="secondary" onclick={close}>Close</Button>
			</div>
		{:else if mutation.receipt}
			<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
				<div role="status" class="space-y-3 rounded-xl border p-4">
					<h3 class="font-semibold">Vitals recorded</h3>
					<p class="text-sm text-muted-foreground">
						Your measurements have been saved for this encounter.
					</p>
					<p class="text-xs break-all text-muted-foreground">Reference: {mutation.receipt.uid}</p>
					{#if !canAccessVitals(stores, context, 'read')}<p class="text-sm text-muted-foreground">
							Your account can record vitals but cannot view the reading history.
						</p>{/if}
				</div>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button onclick={close}>Done</Button>
			</div>
		{:else}
			<VitalsForm {context} {mutation} onSave={save} onCancel={close} />
		{/if}
	</SheetContent>
</SheetModal>
