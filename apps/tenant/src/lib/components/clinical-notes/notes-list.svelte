<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { useClinicalNotes } from '$lib/hooks/clinical-notes/use-clinical-notes';
	import { canAccessNotes, noteSession } from '$lib/utils/clinical-notes';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let { context, onCreate }: { context: ClinicalNoteContext; onCreate?: () => void } = $props();
	let offset = $state(0);
	const query = useClinicalNotes(
		() => context,
		'list',
		() => ({ limit: 10, offset })
	);
	const allowed = $derived(canAccessNotes(stores, context));
	const total = $derived(query.data?.meta?.total ?? 0);
	$effect(() => {
		if (query.isSuccess && offset > 0 && offset >= total)
			offset = Math.max(0, Math.ceil(total / 10) - 1) * 10;
	});
	function open(note: ClinicalNoteSummary) {
		if (!allowed) return;
		stores.AppStore.toggleModals({
			name: AppModals.CLINICAL_NOTE_MODAL,
			open: true,
			context: { ...context, session: noteSession(stores), noteUid: note.uid }
		});
	}
</script>

{#if !allowed}
	<EmptyState
		compact
		title="Clinical notes access unavailable"
		description="Your permission or session changed."
	/>
{:else if query.isPending}
	<div class="space-y-3" aria-label="Loading clinical notes">
		{#each [0, 1, 2] as row (row)}<Card class="gap-3 p-4"
				><Skeleton class="h-5 w-40" /><Skeleton class="h-4 w-56" /><Skeleton
					class="h-9 w-24"
				/></Card
			>{/each}
	</div>
{:else if query.isError}
	<EmptyState
		compact
		kind="error"
		title="Couldn’t load clinical notes"
		description={parseError(query.error)}
		onAction={() => {
			void query.refetch();
		}}
	/>
{:else if !query.data?.data.length}
	<EmptyState
		compact
		title="No clinical notes yet"
		description="Finalized notes and your saved drafts will appear here."
		actionLabel={onCreate ? 'Write note' : undefined}
		onAction={onCreate}
	/>
{:else}
	<ol class="space-y-3" aria-label="Clinical notes">
		{#each query.data.data as note (note.uid)}<li>
				<Card class="gap-3 p-4">
					<div class="flex items-start justify-between gap-3">
						<h3 class="text-sm font-semibold break-words">{note.title || 'Clinical note'}</h3>
						<Badge variant="secondary">{note.state === 'final' ? 'Finalized' : 'Draft'}</Badge>
					</div>
					<p class="text-xs text-muted-foreground">
						{note.author?.display_name ?? 'Author details unavailable'} · Saved {encounterDate(
							note.updated_at,
							context.timezone
						)}
					</p>
					<div>
						<Button variant="secondary" onclick={() => open(note)}
							>{note.state === 'draft' ? 'Open draft' : 'Read note'}</Button
						>
					</div>
				</Card>
			</li>{/each}
	</ol>
	{#if total > 10}<div class="flex items-center justify-between gap-2 pt-3">
			<Button
				variant="secondary"
				disabled={!offset || query.isFetching}
				onclick={() => (offset -= 10)}>Previous</Button
			><span class="text-xs text-muted-foreground"
				>{offset + 1}–{Math.min(offset + 10, total)} of {total}</span
			><Button
				variant="secondary"
				disabled={offset + 10 >= total || query.isFetching}
				onclick={() => (offset += 10)}>Next</Button
			>
		</div>{/if}
{/if}
