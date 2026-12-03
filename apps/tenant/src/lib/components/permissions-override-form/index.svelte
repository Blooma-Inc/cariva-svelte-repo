<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { parseError } from '$lib/utils/errorHandler';
	import { stores } from '$lib/store/index.svelte';
	import PermissionEditorStore from '$lib/store/permission-editor/index.svelte';
	import { canEditPermissions } from '$lib/utils/permission-editor';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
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
		untrack(() => userUid),
		useQueryClient()
	);
	const person = createQuery(() => ({ ...editor.queries.person, enabled: editor.allowed }));
	const catalog = createQuery(() => ({ ...editor.queries.catalog, enabled: editor.allowed }));
	const access = createQuery(() => ({ ...editor.queries.access, enabled: editor.allowed }));
	const roles = createQuery(() => ({ ...editor.queries.roles, enabled: editor.allowed }));
	const queryStates = $derived(
		[person, catalog, access, roles].map((query) => ({
			pending: query.isPending,
			fetching: query.isFetching,
			error: query.error
		}))
	);
	const loading = $derived(
		queryStates.some((query) => query.pending) ||
			(!editor.data && queryStates.some((query) => query.fetching))
	);
	const queryError = $derived(queryStates.find((query) => query.error)?.error);
	$effect(() => {
		if (
			editor.allowed &&
			!loading &&
			!queryError &&
			!editor.data &&
			!editor.error &&
			person.data &&
			catalog.data &&
			access.data &&
			roles.data
		) {
			editor.initialize(person.data.data, catalog.data.data, access.data.data, roles.data.data);
		}
	});
	onDestroy(() => editor.dispose());
	$effect(() => {
		if (busy !== (loading || editor.loading || editor.saving))
			busy = loading || editor.loading || editor.saving;
	});
	$effect(() => {
		if (!canEditPermissions(stores) || !editor.allowed || userUid !== editor.userUid)
			editor.dispose();
	});
</script>

{#if !editor.allowed}
	<EmptyState
		class="min-h-0 flex-1 overflow-y-auto overscroll-contain"
		title="Permission access restricted"
		description="You need staff read and management access to edit permissions."
	/>
{:else if editor.data}
	<Editor {editor} {onClose} bind:dirty />
{:else if loading && !queryError}
	<div
		class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-6"
		aria-label="Loading permission editor"
		aria-busy="true"
	>
		<Skeleton class="h-24 w-full" />
		<div class="flex flex-1 gap-4">
			<Skeleton class="hidden w-64 shrink-0 md:block" />
			<div class="flex-1 space-y-3">
				<Skeleton class="h-12 w-full" />{#each [0, 1, 2, 3, 4, 5] as index (index)}<Skeleton
						class="h-16 w-full"
					/>{/each}
			</div>
		</div>
	</div>
{:else}
	<EmptyState
		class="min-h-0 flex-1 overflow-y-auto overscroll-contain"
		kind="error"
		title="Unable to load permissions"
		description={editor.saveError ||
			editor.error ||
			(queryError && parseError(queryError)) ||
			'Please retry loading this staff member’s access.'}
		actionLabel="Retry"
		onAction={() => {
			void editor.load();
		}}
	/>
{/if}

{#if !editor.allowed || !editor.data}
	<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
		<Button variant="secondary" disabled={busy} onclick={onClose}>Close</Button>
	</div>
{/if}
