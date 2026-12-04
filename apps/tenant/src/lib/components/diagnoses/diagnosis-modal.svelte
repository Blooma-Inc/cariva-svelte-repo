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
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { diagnoses } from '$lib/hooks/diagnoses/fetch-key-factory';
	import { diagnosisPatch, diagnosisLabel } from '$lib/utils/diagnoses';
	import { parseError } from '$lib/utils/errorHandler';
	import DiagnosisEditorStore from '$lib/store/diagnoses/editor.svelte';
	import DiagnosisForm from './diagnosis-form.svelte';
	import CorrectionForm from './correction-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.diagnosisModal)!);
	const mutation = new DiagnosisEditorStore(stores, context);
	const client = useQueryClient();
	const encounter = useEncounterRead<EncounterDetailItem>(
		() => context.branchUid,
		'detail',
		() => ({}),
		() => context.encounterUid,
		() => mutation.allowed
	);
	let dirty = $state(false);
	let closeRequested = $state(false);
	const writable = $derived(
		encounter.data?.data.status === 'in_progress' &&
			encounter.data.data.patient_uid === context.patientUid &&
			encounter.data.data.patient_tenant_link_uid === context.linkUid
	);
	const locked = $derived(
		mutation.busy ||
			!!mutation.pending ||
			mutation.needsReload ||
			!writable ||
			encounter.isFetching ||
			encounter.isError
	);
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
		stores.AppStore.toggleModals({ name: AppModals.DIAGNOSIS_MODAL, open: false });
		if (mutation.allowed)
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: context.branchUid,
				encounter_uid: context.encounterUid,
				tab: 'diagnoses'
			});
	}
	async function refresh() {
		await Promise.all([
			client.invalidateQueries({ queryKey: diagnoses.all(context) }),
			client.invalidateQueries({ queryKey: encounters.all(context.tenantUid, context.branchUid) })
		]);
	}
	async function submit(attempt: DiagnosisAttempt | undefined = undefined) {
		const result = await mutation.submit(attempt);
		if (result || mutation.needsReload) await refresh();
		if (result) dirty = false;
	}
	async function save(payload: CreateDiagnosis, primary: DiagnosisItem | undefined = undefined) {
		if (locked) return;
		if (context.mode === 'create')
			await submit({ operation: 'create', payload, key: crypto.randomUUID() });
		else if (context.diagnosis) {
			const patch = diagnosisPatch(payload, context.diagnosis, primary);
			if (Object.keys(patch).length === 2) {
				mutation.error = 'There are no changes to save.';
				return;
			}
			await submit({ operation: 'update', diagnosis: context.diagnosis, payload: patch });
		}
	}
	async function correct(reason: string) {
		if (locked || !context.diagnosis) return;
		await submit({
			operation: 'entered_in_error',
			diagnosis: context.diagnosis,
			payload: {
				reason,
				expected_revision: context.diagnosis.revision,
				expected_relationship_revision: context.diagnosis.relationship_revision
			}
		});
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.DIAGNOSIS_MODAL} closeModal={() => close()}>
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
			aria-label="Close diagnosis"
			disabled={mutation.busy}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle
				>{context.mode === 'create'
					? 'Record diagnosis'
					: context.mode === 'update'
						? 'Edit diagnosis'
						: 'Mark diagnosis entered in error'}</SheetTitle
			><SheetDescription>{context.patientName} · {context.encounterNo}</SheetDescription
			></SheetHeader
		>
		{#if !mutation.allowed}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<EmptyState
					compact
					title="Diagnosis access unavailable"
					description="Your session or permission changed. Close this view and reopen the encounter."
				/>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button variant="secondary" onclick={() => close(true)}>Close</Button>
			</div>
		{:else if mutation.saved}<div
				class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
				role="status"
			>
				<h3 class="font-semibold">
					{context.mode === 'create'
						? 'Diagnosis recorded'
						: context.mode === 'update'
							? 'Diagnosis updated'
							: 'Diagnosis marked entered in error'}
				</h3>
				<p class="break-words">{mutation.saved.display}</p>
				<p class="text-sm text-muted-foreground">
					ICD-11 · {mutation.saved.code} · {mutation.saved.code_version}
				</p>
				<div class="flex flex-wrap gap-2">
					<Badge variant="secondary">{diagnosisLabel(mutation.saved.verification_status)}</Badge
					><Badge variant="secondary">{diagnosisLabel(mutation.saved.priority)}</Badge>
				</div>
				<p class="text-xs break-all text-muted-foreground">Reference: {mutation.saved.uid}</p>
				<p class="text-sm text-muted-foreground">
					Review the encounter list for the latest diagnosis state.
				</p>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button onclick={() => close(true)}>Done</Button>
			</div>
		{:else}
			<div class="max-h-[40dvh] shrink-0 space-y-3 overflow-y-auto overscroll-contain empty:hidden">
				{#if closeRequested}<div class="m-4 space-y-3 rounded-xl border p-4">
						<h3 class="font-semibold">Close this diagnosis?</h3>
						<p class="text-sm">
							Unsaved changes will be lost. If a save is unconfirmed, check the encounter before
							recording another entry.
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
				{#if encounter.isError && encounter.data}<div
						class="m-4 space-y-3 rounded-xl border p-4"
						role="alert"
					>
						<p class="text-sm">
							Couldn’t refresh encounter access. Your draft is retained. Refresh before saving.
						</p>
						<Button
							variant="secondary"
							onclick={() => {
								void encounter.refetch();
							}}>Retry</Button
						>
					</div>{:else if encounter.data && !writable && dirty}<p
						role="alert"
						class="px-4 pt-4 text-sm text-destructive sm:px-6"
					>
						This encounter is no longer writable. Copy any draft text you need before closing.
					</p>{/if}
				{#if mutation.needsReload}<div class="m-4 space-y-3 rounded-xl border p-4">
						<p class="text-sm">
							The saved diagnosis or encounter may have changed. Copy any unsaved text you need,
							then close and review the refreshed diagnoses before editing again.
						</p>
						<Button variant="secondary" onclick={() => close(true)}
							>Close and review diagnoses</Button
						>
					</div>{:else if mutation.pending && !mutation.busy}<div
						class="m-4 space-y-3 rounded-xl border p-4"
					>
						<p class="text-sm">
							The save could not be confirmed. Retry the same request to retrieve its result without
							recording a duplicate.
						</p>
						<Button
							onclick={() => {
								void submit();
							}}>Retry save</Button
						>
					</div>{/if}
			</div>
			{#if encounter.isPending}<div
					class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
					aria-label="Loading diagnosis editor"
				>
					<Skeleton class="h-14 w-full" /><Skeleton class="h-14 w-full" /><Skeleton
						class="h-14 w-full"
					/><Skeleton class="h-32 w-full" />
				</div>
			{:else if encounter.isError && !encounter.data}<div
					class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
				>
					<EmptyState
						compact
						kind="error"
						title="Couldn’t check encounter access"
						description={parseError(encounter.error)}
						onAction={() => {
							void encounter.refetch();
						}}
					/>
				</div>
			{:else if !writable && !mutation.pending && !dirty}<div
					class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
				>
					<EmptyState
						compact
						title="Diagnosis recording unavailable"
						description="Diagnoses can only be recorded or corrected while this encounter is in progress."
					/>
				</div>
				<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
					<Button variant="secondary" onclick={() => close()}>Close</Button>
				</div>
			{:else if context.mode === 'entered_in_error' && context.diagnosis}<CorrectionForm
					diagnosis={context.diagnosis}
					{locked}
					onSave={correct}
					onCancel={() => close()}
					onDirty={(value) => (dirty = value)}
				/>
			{:else}<DiagnosisForm
					{context}
					{locked}
					onSave={save}
					onCancel={() => close()}
					onDirty={(value) => (dirty = value)}
				/>{/if}
		{/if}
	</SheetContent>
</SheetModal>
