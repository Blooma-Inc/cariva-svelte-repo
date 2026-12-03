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
	import X from '@lucide/svelte/icons/x';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { clinicalNotes } from '$lib/hooks/clinical-notes/fetch-key-factory';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { useClinicalNotes } from '$lib/hooks/clinical-notes/use-clinical-notes';
	import { canAccessNotes, canActOnNote } from '$lib/utils/clinical-notes';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import ClinicalNoteEditorStore from '$lib/store/clinical-notes/editor.svelte';
	import NoteContentForm from './note-content-form.svelte';
	import NoteConfirmForm from './note-confirm-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.clinicalNoteModal)!);
	const mutation = new ClinicalNoteEditorStore(stores, context);
	const client = useQueryClient();
	let editing = $state(!context.noteUid);
	let editNote = $state<ClinicalNoteDetail | null>(null);
	let editKey = $state(0);
	let dirty = $state(false);
	let closeRequested = $state(false);
	let reloadRequested = $state(false);
	let action = $state<'finalize' | 'discard' | null>(null);
	let actionNote = $state<ClinicalNoteDetail | null>(null);
	let notice = $state('');
	let refreshing = $state(false);
	let refreshError = $state('');
	const uid = $derived(mutation.saved?.uid ?? context.noteUid ?? '');
	const detail = useClinicalNotes(
		() => context,
		'detail',
		() => ({}),
		() => uid,
		() => mutation.allowed && !!uid
	);
	const eligibility = useClinicalNotes(
		() => context,
		'eligibility',
		() => ({}),
		() => '',
		() => mutation.allowed && !context.noteUid && !mutation.saved
	);
	const note = $derived(
		detail.data?.data && (!mutation.saved || detail.data.data.version >= mutation.saved.version)
			? detail.data.data
			: mutation.saved
	);
	const locked = $derived(
		mutation.busy || !!mutation.pending || mutation.needsReload || refreshing
	);
	onDestroy(() => mutation.clear());
	$effect(() => {
		if (!mutation.allowed) {
			mutation.clear();
			editNote = null;
			actionNote = null;
			editing = false;
			dirty = false;
		}
	});
	function close(force = false) {
		if (mutation.busy || refreshing) return;
		if (!force && (dirty || mutation.pending)) {
			closeRequested = true;
			return;
		}
		stores.AppStore.toggleModals({ name: AppModals.CLINICAL_NOTE_MODAL, open: false });
	}
	async function run(attempt: ClinicalNoteAttempt | undefined = undefined) {
		const result = await mutation.submit(attempt);
		if (result) {
			client.setQueryData(
				clinicalNotes.read(context, 'detail', {}, result.uid).keys(context.session),
				{ data: result, meta: null, message: '', status: 'success' }
			);
			editing = false;
			dirty = false;
			action = null;
			notice =
				result.state === 'final'
					? 'Note finalized.'
					: result.state === 'discarded'
						? 'Draft discarded.'
						: 'Draft saved.';
		}
		await Promise.all([
			client.invalidateQueries({ queryKey: clinicalNotes.all(context) }),
			client.invalidateQueries({
				queryKey: encounters
					.workspace(context.tenantUid, context.branchUid, 'detail', {}, context.encounterUid)
					.keys()
			})
		]);
	}
	async function save(content: ClinicalNoteContent) {
		if (locked) return;
		if (!editNote) {
			const current = await eligibility.refetch();
			if (!current.isSuccess || !current.data?.data.can_create) return;
			await run({ operation: 'create', payload: content, key: crypto.randomUUID() });
		} else
			await run({
				operation: 'update',
				note: $state.snapshot(editNote),
				payload: { ...content, expected_version: editNote.version }
			});
	}
	function edit() {
		if (!note || !canActOnNote(stores, context, note, 'update') || locked) return;
		editNote = $state.snapshot(note);
		editKey++;
		editing = true;
		notice = '';
	}
	function cancelEdit() {
		if (dirty) {
			closeRequested = true;
			return;
		}
		if (!note) close();
		else editing = false;
	}
	function confirm(next: 'finalize' | 'discard') {
		if (!note || locked || !canActOnNote(stores, context, note, next)) return;
		actionNote = $state.snapshot(note);
		action = next;
	}
	async function perform(reason: string | undefined = undefined) {
		if (!action || !actionNote || locked) return;
		if (action === 'finalize')
			await run({
				operation: action,
				note: $state.snapshot(actionNote),
				payload: { expected_version: actionNote.version },
				key: crypto.randomUUID()
			});
		else
			await run({
				operation: action,
				note: $state.snapshot(actionNote),
				payload: { expected_version: actionNote.version, reason: reason ?? '' }
			});
	}
	async function reloadSaved() {
		refreshing = true;
		refreshError = '';
		try {
			const response = await detail.refetch();
			if (!response.isSuccess || !response.data) {
				refreshError = parseError(response.error);
				return;
			}
			mutation.reloaded(response.data.data);
			editNote = null;
			editing = false;
			action = null;
			dirty = false;
			reloadRequested = false;
		} finally {
			refreshing = false;
		}
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.CLINICAL_NOTE_MODAL} closeModal={() => close()}>
	<SheetContent
		showCloseButton={false}
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
		onInteractOutside={(e) => {
			if (mutation.busy || refreshing || dirty || mutation.pending) {
				e.preventDefault();
				close();
			}
		}}
		onEscapeKeydown={(e) => {
			if (mutation.busy || refreshing || dirty || mutation.pending) {
				e.preventDefault();
				close();
			}
		}}
	>
		<Button
			variant="ghost"
			size="icon-sm"
			class="absolute top-2 right-2"
			aria-label="Close note"
			disabled={mutation.busy || refreshing}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>{editing ? 'Write clinical note' : 'Clinical note'}</SheetTitle><SheetDescription
				>{context.patientName} · {context.encounterNo}</SheetDescription
			></SheetHeader
		>
		{#if !mutation.allowed}
			<EmptyState
				compact
				title="Clinical-note access unavailable"
				description="Your session or permissions changed. Close this view and reopen the encounter."
			/>
		{:else}
			<div class="max-h-[40dvh] shrink-0 space-y-4 overflow-y-auto overscroll-contain empty:hidden">
				{#if closeRequested}
					<div class="m-4 space-y-4 rounded-xl border p-4 sm:mx-6">
						<h3 class="font-semibold">Close this note?</h3>
						<p class="text-sm text-muted-foreground">
							Unsaved changes will be lost. If a save is unconfirmed, the note may already be saved;
							check the notes list before creating another.
						</p>
						<div class="flex justify-end gap-2">
							<Button variant="secondary" onclick={() => (closeRequested = false)}
								>Keep working</Button
							><Button variant="destructive" onclick={() => close(true)}>Close note</Button>
						</div>
					</div>
				{/if}
				{#if notice}<p role="status" class="px-4 pt-4 text-sm text-primary sm:px-6">
						{notice}
					</p>{/if}
				{#if mutation.error}<p role="alert" class="px-4 pt-4 text-sm text-destructive sm:px-6">
						{mutation.error}
					</p>{/if}
				{#if mutation.pending && !mutation.busy && !mutation.needsReload}
					<div class="m-4 space-y-3 rounded-xl border p-4 sm:mx-6">
						<p class="text-sm">
							The save could not be confirmed. Retry the same request to retrieve its result without
							creating a duplicate.
						</p>
						<Button
							onclick={() => {
								void run();
							}}>Retry save</Button
						>
					</div>
				{/if}
				{#if mutation.needsReload}
					<div class="m-4 space-y-3 rounded-xl border p-4 sm:mx-6">
						<p class="text-sm">
							The note may have changed. Reload the saved version before making further changes.
						</p>
						{#if canAccessNotes(stores, context) && uid}
							{#if reloadRequested}<p class="text-xs text-muted-foreground">
									Reloading replaces any unsaved text. Copy anything you need before continuing.
								</p>
								<Button
									disabled={refreshing}
									onclick={() => {
										void reloadSaved();
									}}>Use latest saved version</Button
								><Button variant="secondary" onclick={() => (reloadRequested = false)}
									>Cancel reload</Button
								>
							{:else}<Button variant="secondary" onclick={() => (reloadRequested = true)}
									>Reload saved note</Button
								>{/if}
						{:else}<p class="text-sm">
								Close this form and reopen the encounter to refresh access and eligibility.
							</p>{/if}
						{#if refreshError}<p role="alert" class="px-4 pt-4 text-sm text-destructive sm:px-6">
								{refreshError}
							</p>{/if}
					</div>
				{/if}
			</div>
			{#if editing}
				{#if !editNote && eligibility.isPending}<div
						class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
						aria-label="Loading note editor"
					>
						<Skeleton class="h-14 w-full" /><Skeleton class="h-72 w-full" />
					</div>
				{:else if !editNote && eligibility.isError}<EmptyState
						compact
						kind="error"
						title="Couldn’t check note authoring access"
						description={parseError(eligibility.error)}
						onAction={() => {
							void eligibility.refetch();
						}}
					/>
				{:else if !editNote && !eligibility.data?.data.can_create}<EmptyState
						compact
						title="Authoring unavailable"
						description={eligibility.data?.data.reason ??
							'Notes can only be written while the encounter is in progress.'}
					/>
				{:else}{#key editKey}<NoteContentForm
							note={editNote}
							locked={locked || eligibility.isFetching}
							onSave={save}
							onCancel={cancelEdit}
							onDirty={(value) => (dirty = value)}
						/>{/key}{/if}
			{:else if !note && detail.isPending}<div
					class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
					aria-label="Loading clinical note"
				>
					<Skeleton class="h-6 w-56" /><Skeleton class="h-4 w-40" /><Skeleton class="h-72 w-full" />
				</div>
			{:else if !note && detail.isError}<EmptyState
					compact
					kind="error"
					title="Couldn’t load clinical note"
					description={parseError(detail.error)}
					onAction={() => {
						void detail.refetch();
					}}
				/>
			{:else if note}
				<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
					<div class="space-y-2">
						<Badge variant="secondary"
							>{note.state === 'final'
								? 'Finalized'
								: note.state === 'discarded'
									? 'Discarded'
									: 'Draft'}</Badge
						>
						<h3 class="text-base font-semibold break-words">{note.title || 'Clinical note'}</h3>
						<p class="text-xs text-muted-foreground">
							{note.author?.display_name ?? 'Author details unavailable'} · Version {note.version}
						</p>
						<p class="text-xs text-muted-foreground">
							Saved {encounterDate(note.updated_at, context.timezone)} · {context.timezone}
						</p>
						{#if note.finalized_at}<p class="text-xs text-muted-foreground">
								Finalized {encounterDate(note.finalized_at, context.timezone)}
							</p>{/if}
					</div>
					<div class="rounded-xl border p-4 text-sm break-words whitespace-pre-wrap">
						{note.body}
					</div>
					{#if note.discard_reason}<p class="text-sm">Discard reason: {note.discard_reason}</p>{/if}
					{#if !canAccessNotes(stores, context)}<p class="text-sm text-muted-foreground">
							This is your saved receipt. Your account cannot read note history.
						</p>{/if}
					{#if action}{#key action}<NoteConfirmForm
								{action}
								{locked}
								onConfirm={perform}
							/>{/key}{/if}
				</div>
				<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
					{#if action}
						<Button variant="secondary" disabled={locked} onclick={() => (action = null)}
							>Cancel</Button
						>
						{#if action === 'discard'}
							<Button
								type="submit"
								form="clinical-note-confirm"
								variant="destructive"
								disabled={locked}
								isLoading={mutation.busy}>Discard draft</Button
							>
						{:else}
							<Button
								disabled={locked}
								isLoading={mutation.busy}
								onclick={() => {
									void perform();
								}}>Finalize note</Button
							>
						{/if}
					{/if}
					{#if !action && canActOnNote(stores, context, note, 'update')}<Button
							variant="secondary"
							disabled={locked}
							onclick={edit}>Edit draft</Button
						>{/if}
					{#if !action && canActOnNote(stores, context, note, 'discard')}<Button
							variant="destructive"
							disabled={locked}
							onclick={() => confirm('discard')}>Discard draft</Button
						>{/if}
					{#if !action && canActOnNote(stores, context, note, 'finalize')}<Button
							disabled={locked}
							onclick={() => confirm('finalize')}>Finalize note</Button
						>{/if}
					<Button variant="secondary" disabled={mutation.busy || refreshing} onclick={() => close()}
						>Close</Button
					>
				</div>
			{/if}
		{/if}
	</SheetContent>
</SheetModal>
