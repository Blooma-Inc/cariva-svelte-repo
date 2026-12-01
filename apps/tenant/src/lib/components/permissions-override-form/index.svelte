<script lang="ts">
	import { onMount, onDestroy, untrack } from 'svelte';
	import { stores } from '$lib/store/index.svelte';
	import PermissionEditorStore from '$lib/store/permission-editor/index.svelte';
	import { canEditPermissions } from '$lib/utils/permission-editor';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import Editor from './editor.svelte';
	let {
		userUid,
		onClose = () => {},
		dirty = $bindable(false),
		busy = $bindable(false)
	}: { userUid: string; onClose?: () => void; dirty?: boolean; busy?: boolean } = $props();
	const editor = new PermissionEditorStore(
		stores,
		untrack(() => stores.AuthStore.sessionKey),
		untrack(() => userUid)
	);
	onMount(() => {
		void editor.load();
	});
	onDestroy(() => editor.dispose());
	$effect(() => {
		if (busy !== (editor.loading || editor.saving)) busy = editor.loading || editor.saving;
	});
	$effect(() => {
		if (!canEditPermissions(stores) || !editor.allowed || userUid !== editor.userUid)
			editor.dispose();
	});
</script>

{#if !editor.allowed}
	<EmptyState
		title="Permission access restricted"
		description="You need staff read and management access to edit permissions."
	/>
{:else if editor.data}
	<Editor {editor} {onClose} bind:dirty />
{:else if editor.loading}
	<div
		class="flex min-h-0 flex-1 flex-col gap-4"
		aria-label="Loading permission editor"
		aria-busy="true"
	>
		<Skeleton class="h-24 w-full" />
		<div class="flex flex-1 gap-4">
			<Skeleton class="hidden w-52 shrink-0 md:block" />
			<div class="flex-1 space-y-3">
				<Skeleton class="h-12 w-full" />{#each [0, 1, 2, 3, 4, 5] as index (index)}<Skeleton
						class="h-16 w-full"
					/>{/each}
			</div>
		</div>
		<Skeleton class="h-14 w-full" />
	</div>
{:else}
	<EmptyState
		kind="error"
		title="Unable to load permissions"
		description={editor.error || 'Please retry loading this staff member’s access.'}
		actionLabel="Retry"
		onAction={() => {
			void editor.load();
		}}
	/>
{/if}
