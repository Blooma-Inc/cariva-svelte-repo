<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import Check from '@lucide/svelte/icons/check';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import type PermissionEditorStore from '$lib/store/permission-editor/index.svelte';
	import { roleAssignmentSchema } from '$lib/utils/permission-editor';
	let {
		editor,
		onCancel,
		onSaved,
		onRefresh,
		dirty = $bindable(false)
	}: {
		editor: PermissionEditorStore;
		onCancel: () => void;
		onSaved: () => void;
		onRefresh: () => Promise<void>;
		dirty?: boolean;
	} = $props();
	const initial = untrack(() => editor.data?.access.roles.map((item) => item.uid) ?? []);
	const form = superForm(
		{ role_uids: initial, confirmEmpty: false, search: '' },
		{ SPA: true, validators: zod4Client(roleAssignmentSchema) }
	);
	const { form: values } = form;
	const changed = $derived(
		JSON.stringify([...$values.role_uids].sort()) !==
			JSON.stringify([...(editor.data?.access.roles.map((item) => item.uid) ?? [])].sort())
	);
	const options = $derived([
		...(editor.data?.roleCatalog ?? []),
		...(editor.data?.access.roles.filter(
			(item) => !editor.data?.roleCatalog.some((role) => role.uid === item.uid)
		) ?? [])
	]);
	$effect(() => {
		if (dirty !== changed) dirty = changed;
	});
	async function save() {
		const result = await form.validateForm();
		if (
			!result.valid ||
			!changed ||
			editor.saving ||
			!editor.allowed ||
			(!$values.role_uids.length && !$values.confirmEmpty)
		)
			return;
		const saved = await editor.saveRoles(result.data.role_uids, result.data.confirmEmpty);
		await onRefresh();
		if (saved) {
			toast.success('Staff roles saved. Existing overrides were preserved.');
			onSaved();
		} else $values.confirmEmpty = false;
	}
</script>

<div
	class="flex max-h-[45svh] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto rounded-xl border bg-muted/20 p-4"
>
	<h3 class="text-sm font-semibold">Change assigned roles</h3>
	<p class="text-xs text-muted-foreground">
		This replaces the assigned role set. Explicit permission overrides are preserved. Save or cancel
		this role draft before editing overrides.
	</p>
	<FormField {form} name="search"
		><DataTableSearch
			aria-label="Find a role"
			placeholder="Search roles"
			bind:value={$values.search}
			onkeydown={(event) => {
				if (event.key === 'Enter') event.preventDefault();
			}}
		/></FormField
	>
	<div class="grid max-h-40 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
		{#each options.filter((item) => `${item.name} ${item.description}`
				.toLowerCase()
				.includes($values.search.toLowerCase())) as item (item.uid)}<FormField
				{form}
				name="role_uids"
				><CheckField
					label={item.name}
					disabled={editor.loading ||
						editor.saving ||
						!editor.allowed ||
						(!editor.data?.roleCatalog.some((role) => role.uid === item.uid) &&
							!$values.role_uids.includes(item.uid))}
					checked={$values.role_uids.includes(item.uid)}
					onCheckedChange={(checked) => {
						$values.role_uids = checked
							? [...new Set([...$values.role_uids, item.uid])]
							: $values.role_uids.filter((uid) => uid !== item.uid);
						$values.confirmEmpty = false;
					}}
				/></FormField
			>{/each}
	</div>
	{#if !$values.role_uids.length}<div
			class="rounded-lg border border-destructive/30 bg-destructive/5 p-3"
		>
			<FormField {form} name="confirmEmpty"
				><CheckField
					label="I confirm that all assigned roles should be removed."
					bind:checked={$values.confirmEmpty}
					disabled={editor.loading || editor.saving}
				/></FormField
			>
			<p class="mt-2 text-xs text-muted-foreground">
				This revokes role-based access. Saved explicit overrides remain in place.
			</p>
		</div>{/if}
	<div class="flex flex-wrap items-center justify-between gap-3">
		<p class="text-xs text-muted-foreground">
			{$values.role_uids.length} selected · {changed ? 'Unsaved role changes' : 'No role changes'}
		</p>
		<div class="flex gap-2">
			<Button
				type="button"
				variant="secondary"
				disabled={editor.loading || editor.saving}
				onclick={onCancel}>Cancel role changes</Button
			><Button
				type="button"
				disabled={!changed ||
					editor.loading ||
					editor.saving ||
					!editor.allowed ||
					(!$values.role_uids.length && !$values.confirmEmpty)}
				isLoading={editor.saving}
				onclick={() => {
					void save();
				}}><Check class="size-3" />Save roles</Button
			>
		</div>
	</div>
</div>
