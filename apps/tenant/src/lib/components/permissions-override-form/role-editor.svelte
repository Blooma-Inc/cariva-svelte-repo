<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import Check from '@lucide/svelte/icons/check';
	import UserMinus from '@lucide/svelte/icons/user-minus';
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
	const initial = untrack(() => editor.data?.access.role?.uid ?? null);
	const form = superForm(
		{ role_uid: initial, confirmEmpty: false },
		{ SPA: true, validators: zod4Client(roleAssignmentSchema) }
	);
	const { form: values } = form;
	const changed = $derived($values.role_uid !== (editor.data?.access.role?.uid ?? null));
	const options = $derived(
		(editor.data?.roleCatalog ?? []).map((item) => ({ value: item.uid, label: item.name }))
	);
	const selected = $derived($values.role_uid ?? '');
	const current = $derived(
		editor.data?.access.role?.uid === selected ? editor.data.access.role : null
	);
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
			(!$values.role_uid && !$values.confirmEmpty)
		)
			return;
		const saved = await editor.saveRole(result.data.role_uid, result.data.confirmEmpty);
		await onRefresh();
		if (saved) {
			toast.success('Staff role saved. Existing overrides were preserved.');
			onSaved();
		} else {
			$values.role_uid = editor.data?.access.role?.uid ?? null;
			$values.confirmEmpty = false;
		}
	}
</script>

<div
	class="flex max-h-[45svh] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto rounded-xl border bg-muted/20 p-4"
>
	<h3 class="text-sm font-semibold">Change assigned role</h3>
	<p class="text-xs text-muted-foreground">
		Each staff member has one role. Selecting another replaces the current role. Explicit permission
		overrides are preserved.
	</p>

	<FormField {form} name="role_uid"
		><SearchableSelectField
			label="Role"
			placeholder="Choose one role"
			{options}
			value={selected}
			selectedOption={current ? { value: current.uid, label: current.name } : null}
			disabled={editor.loading || editor.saving || !editor.allowed}
			onValueChange={(value) => {
				$values.role_uid = value || null;
				$values.confirmEmpty = false;
			}}
		/></FormField
	>
	<Button
		class="w-fit"
		type="button"
		variant="destructive"
		disabled={editor.loading || editor.saving || !$values.role_uid}
		onclick={() => {
			$values.role_uid = null;
			$values.confirmEmpty = false;
		}}><UserMinus class="size-3" />Remove assigned role</Button
	>
	{#if !$values.role_uid && editor.data?.access.role}<div
			class="rounded-lg border border-destructive/30 bg-destructive/5 p-3"
		>
			<FormField {form} name="confirmEmpty"
				><CheckField
					label="I confirm removal of the assigned role."
					bind:checked={$values.confirmEmpty}
					disabled={editor.loading || editor.saving}
				/></FormField
			>
			<p class="mt-2 text-xs text-muted-foreground">
				This revokes role-based access. Saved explicit overrides remain in place.
			</p>
		</div>{/if}
	{#if editor.saveError}<p
			role="alert"
			class="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
		>
			{editor.saveError}
		</p>{/if}
	<div class="flex flex-wrap items-center justify-between gap-3">
		<p class="text-xs text-muted-foreground">
			{changed ? 'Unsaved role change' : 'No role change'}
		</p>
		<div class="flex gap-2">
			<Button
				type="button"
				variant="secondary"
				disabled={editor.loading || editor.saving}
				onclick={onCancel}>Cancel role change</Button
			><Button
				type="button"
				variant={!$values.role_uid ? 'destructive' : 'default'}
				disabled={!changed ||
					editor.loading ||
					editor.saving ||
					!editor.allowed ||
					(!$values.role_uid && !$values.confirmEmpty)}
				isLoading={editor.saving}
				onclick={() => {
					void save();
				}}><Check class="size-3" />Save role</Button
			>
		</div>
	</div>
</div>
