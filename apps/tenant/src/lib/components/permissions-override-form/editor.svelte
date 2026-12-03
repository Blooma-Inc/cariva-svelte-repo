<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormControl, FormField } from '@cariva/ui/components/ui/form/index.js';
	import * as Select from '@cariva/ui/components/ui/select/index.js';
	import { DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import * as Table from '@cariva/ui/components/ui/table/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { FilterChip } from '@cariva/ui/components/filter-chip/index.js';
	import RoleEditor from './role-editor.svelte';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Check from '@lucide/svelte/icons/check';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { AUTH, ROLES, STAFF } from '$lib/constants/api';
	import { stores } from '$lib/store/index.svelte';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import type PermissionEditorStore from '$lib/store/permission-editor/index.svelte';
	import {
		permissionEditorSchema,
		overrideChoices,
		permissionAccess,
		permissionChanges,
		type OverrideChoice
	} from '$lib/utils/permission-editor';
	let {
		editor,
		onClose,
		dirty = $bindable(false)
	}: { editor: PermissionEditorStore; onClose: () => void; dirty?: boolean } = $props();
	const client = useQueryClient();
	const initial = () => ({
		search: '',
		moduleSearch: '',
		rows: (editor.data?.rows ?? []).map((row) => ({ uid: row.uid, choice: row.choice }))
	});
	let roleEditing = $state(false);
	let roleDirty = $state(false);
	let module = $state('');
	let access = $state('');
	let overrideFilter = $state('');
	let changedOnly = $state(false);
	const form = superForm(initial(), {
		SPA: true,
		dataType: 'json',
		resetForm: false,
		validators: zod4Client(permissionEditorSchema),
		onSubmit: async ({ cancel }) => {
			cancel();
			const result = await form.validateForm();
			if (!result.valid || !editor.allowed || !changes.length || disabled || roleEditing) return;
			const saved = await editor.save(result.data.rows);
			if (saved) {
				$formData.rows = saved.draft;
				if (saved.success) toast.success('Permissions saved.');
			}
			await client.invalidateQueries({
				predicate: (query) => !editor.isReadQuery(query.queryKey) && query.queryKey[0] === ROLES.ALL
			});
		}
	});
	const { form: formData, enhance } = form;
	const rows = $derived(editor.data?.rows ?? []);
	const changes = $derived(permissionChanges(rows, $formData.rows));
	const changedUids = $derived(new Set(changes.map((item) => item.row.uid)));
	const disabled = $derived(editor.loading || editor.saving || !editor.allowed);
	const modules = $derived([...new Set(rows.map((row) => row.module))]);
	const moduleLabel = (value: string) =>
		value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
	const visible = $derived(
		rows.flatMap((row, index) => {
			const choice = $formData.rows[index]?.choice ?? row.choice;
			const matches =
				(!module || row.module === module) &&
				(!changedOnly || changedUids.has(row.uid)) &&
				(!access || permissionAccess(row, choice) === (access === 'allowed')) &&
				(!overrideFilter ||
					(overrideFilter === 'custom' ? choice !== 'default' : choice === 'default')) &&
				`${row.name} ${row.code} ${row.description}`
					.toLowerCase()
					.includes($formData.search.trim().toLowerCase());
			return matches ? [{ row, index, choice }] : [];
		})
	);
	$effect(() => {
		const next = changes.length > 0 || roleDirty;
		if (dirty !== next) dirty = next;
	});
	function undo(uid: string) {
		const row = rows.find((item) => item.uid === uid),
			item = $formData.rows.find((item) => item.uid === uid);
		if (row && item) item.choice = row.choice;
	}
	function resetOverrides() {
		$formData.rows = rows.map((row) => ({
			uid: row.uid,
			choice: row.is_enabled ? 'default' : row.choice
		}));
	}
	function clearFilters() {
		module = '';
		access = '';
		overrideFilter = '';
		changedOnly = false;
		$formData.search = '';
		$formData.moduleSearch = '';
	}
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<div class="flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4">
			<div>
				<p class="text-sm font-semibold">
					{editor.data?.staff.first_name}
					{editor.data?.staff.last_name}
				</p>
				<div class="mt-2 flex flex-wrap gap-1">
					{#if editor.data?.access.role}<Badge variant="secondary"
							>{editor.data.access.role.name}</Badge
						>{:else}<span class="text-sm text-muted-foreground">No role assigned</span>{/if}
				</div>
				<p class="mt-2 text-xs text-muted-foreground">
					One role provides default permissions. Overrides apply only to this staff member.
				</p>
				<p class="mt-1 text-xs text-muted-foreground">
					{editor.data?.staff.branch_assignments.map((item) => item.branch.name).join(', ') ||
						'No branch assigned'}
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				{#if changes.length}<Badge variant="warning"
						>{changes.length} unsaved {changes.length === 1 ? 'change' : 'changes'}</Badge
					>{/if}<Button
					type="button"
					variant="secondary"
					disabled={disabled || !!changes.length || roleEditing}
					onclick={() => {
						roleEditing = true;
					}}><Pencil class="size-3" />Change role</Button
				>
			</div>
		</div>
		{#if roleEditing}<RoleEditor
				{editor}
				bind:dirty={roleDirty}
				onCancel={() => {
					roleEditing = false;
					roleDirty = false;
				}}
				onRefresh={async () => {
					$formData.rows = (editor.data?.rows ?? []).map((row) => ({
						uid: row.uid,
						choice: row.choice
					}));
					await client.invalidateQueries({
						predicate: (query) =>
							!editor.isReadQuery(query.queryKey) &&
							(query.queryKey[0] === ROLES.ALL ||
								query.queryKey.includes(STAFF.ALL) ||
								query.queryKey.includes(editor.userUid) ||
								(editor.userUid === stores.AuthStore.user.uid &&
									query.queryKey[0] === AUTH.CURRENT_USER))
					});
				}}
				onSaved={() => {
					roleEditing = false;
					roleDirty = false;
				}}
			/>{/if}
		<div class="flex flex-col gap-4 md:min-h-0 md:flex-1 md:flex-row">
			<aside
				class="flex shrink-0 flex-col gap-3 rounded-xl border p-3 md:w-64 md:overflow-y-auto md:overscroll-contain"
			>
				<h3 class="text-sm font-semibold">Modules</h3>
				<FormField {form} name="moduleSearch"
					><DataTableSearch
						aria-label="Find a permission module"
						onkeydown={(event) => {
							if (event.key === 'Enter') event.preventDefault();
						}}
						placeholder="Find a module"
						bind:value={$formData.moduleSearch}
					/></FormField
				>
				<div class="flex gap-1 overflow-x-auto md:flex-col">
					<Button
						type="button"
						variant={module === '' ? 'secondary' : 'ghost'}
						class="shrink-0 justify-between"
						onclick={() => {
							module = '';
						}}>All permissions <span>{rows.length}</span></Button
					>{#each modules.filter((item) => moduleLabel(item)
							.toLowerCase()
							.includes($formData.moduleSearch.toLowerCase())) as item (item)}<Button
							type="button"
							variant={module === item ? 'secondary' : 'ghost'}
							class="shrink-0 justify-between gap-2"
							onclick={() => {
								module = item;
							}}
							>{moduleLabel(item)}<span class="text-xs text-muted-foreground"
								>{rows.filter((row) => row.module === item)
									.length}{#if changes.some((change) => change.row.module === item)}
									· <span class="text-warning"
										>{changes.filter((change) => change.row.module === item).length} changed</span
									>{/if}</span
							></Button
						>{/each}
				</div>
			</aside>
			<div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain">
				<FormField {form} name="search"
					><DataTableSearch
						aria-label="Search permissions"
						onkeydown={(event) => {
							if (event.key === 'Enter') event.preventDefault();
						}}
						placeholder="Search permissions by name or code"
						bind:value={$formData.search}
					/></FormField
				>
				<div class="flex flex-wrap items-center gap-3">
					<FilterChip
						label="Access"
						value={access}
						defaultValue=""
						onValueChange={(value) => {
							access = String(value);
						}}
						options={[
							{ value: 'allowed', label: 'Allowed' },
							{ value: 'blocked', label: 'Blocked' }
						]}
					/><FilterChip
						label="Overrides"
						value={overrideFilter}
						defaultValue=""
						onValueChange={(value) => {
							overrideFilter = String(value);
						}}
						options={[
							{ value: 'custom', label: 'User overrides' },
							{ value: 'default', label: 'Role defaults' }
						]}
					/><Button
						type="button"
						variant={changedOnly ? 'secondary' : 'ghost'}
						size="sm"
						onclick={() => {
							changedOnly = !changedOnly;
						}}
						aria-pressed={changedOnly}>Show changed only</Button
					>
				</div>

				<h3 class="text-base font-semibold">{module ? moduleLabel(module) : 'All permissions'}</h3>
				{#if editor.data?.unlistedOverrides}<p class="rounded-lg border bg-muted p-3 text-xs">
						{editor.data.unlistedOverrides} existing overrides are outside the editable catalog and will
						be preserved.
					</p>{/if}
				{#if visible.length}
					<div class="rounded-xl border">
						<Table.Root
							><Table.Header
								><Table.Row
									><Table.Head>Permission</Table.Head><Table.Head>Role default</Table.Head
									><Table.Head>User override</Table.Head><Table.Head>Access preview</Table.Head
									></Table.Row
								></Table.Header
							><Table.Body>
								{#each visible as { row, index, choice } (row.uid)}<Table.Row
										><Table.Cell
											><p class="font-medium">{row.name}</p>
											<p class="mt-1 text-xs text-muted-foreground">{row.code}</p>
											{#if !row.is_enabled}<p class="text-xs text-muted-foreground">
													Not editable
												</p>{/if}</Table.Cell
										><Table.Cell>{row.roleDefault ? 'Allowed' : 'Blocked'}</Table.Cell><Table.Cell
											><div class="min-w-44">
												<FormField {form} name={`rows[${index}].choice`}
													><FormControl
														>{#snippet children({ props })}<Select.Root
																type="single"
																disabled={disabled || roleEditing || !row.is_enabled}
																value={choice}
																onValueChange={(value) => {
																	$formData.rows[index].choice = value as OverrideChoice;
																}}
																><Select.Trigger
																	{...props}
																	size="sm"
																	aria-label={`Override ${row.name}`}
																	>{overrideChoices[choice]}</Select.Trigger
																><Select.Content
																	>{#each Object.entries(overrideChoices) as [value, label] (value)}<Select.Item
																			{value}
																			{label}>{label}</Select.Item
																		>{/each}</Select.Content
																></Select.Root
															>{/snippet}</FormControl
													></FormField
												>{#if changedUids.has(row.uid)}<span class="text-xs text-muted-foreground"
														>Unsaved change</span
													>{/if}
											</div></Table.Cell
										><Table.Cell
											><Badge variant={permissionAccess(row, choice) ? 'default' : 'destructive'}
												>{permissionAccess(row, choice) ? 'Allowed' : 'Blocked'}</Badge
											>
											<p class="mt-1 text-xs text-muted-foreground">
												{choice === 'default' ? 'From role' : 'User override'}
											</p></Table.Cell
										></Table.Row
									>{/each}
							</Table.Body></Table.Root
						>
					</div>
				{:else}<EmptyState
						compact
						kind="no-results"
						title="No matching permissions"
						description="Try another module, search or filter."
						actionLabel="Clear filters"
						onAction={clearFilters}
					/>{/if}
				<p class="text-xs text-muted-foreground">
					Use role default removes the override and follows future role changes. Access previews
					include unsaved changes; branch assignments and workflow rules still apply.
				</p>
				{#if changes.length}<div
						class="space-y-2 rounded-xl border border-warning/30 bg-warning/5 p-4"
					>
						<h3 class="text-sm font-semibold">
							Review {changes.length}
							{changes.length === 1 ? 'change' : 'changes'}
						</h3>
						{#each changes as change (change.row.uid)}<div
								class="flex items-center justify-between gap-2 text-sm"
							>
								<span
									><span class="font-medium">{change.row.name}:</span>
									{permissionAccess(change.row, change.row.choice) ? 'Allowed' : 'Blocked'} → {permissionAccess(
										change.row,
										change.choice
									)
										? 'Allowed'
										: 'Blocked'}
									<span class="text-xs text-muted-foreground"
										>({overrideChoices[change.choice]})</span
									></span
								><Button
									type="button"
									variant="ghost"
									size="sm"
									{disabled}
									onclick={() => undo(change.row.uid)}><Undo2 class="size-3" />Undo</Button
								>
							</div>{/each}
					</div>{/if}
				{#if editor.saveError && !roleEditing}<p
						role="alert"
						class="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
					>
						{editor.saveError}
					</p>{/if}
			</div>
		</div>
	</div>
	<div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t p-4 sm:p-6">
		<Button
			type="button"
			variant="secondary"
			disabled={disabled ||
				roleEditing ||
				!$formData.rows.some(
					(row) =>
						row.choice !== 'default' && rows.find((initial) => initial.uid === row.uid)?.is_enabled
				)}
			onclick={resetOverrides}><RotateCcw class="size-3" />Reset overrides</Button
		>
		<div class="flex gap-2">
			<Button type="button" variant="secondary" {disabled} onclick={onClose}>Cancel</Button><Button
				type="submit"
				disabled={disabled || roleEditing || !changes.length}
				isLoading={editor.saving}
				><Check class="size-3" />Save {changes.length || ''}
				{changes.length === 1 ? 'change' : 'changes'}</Button
			>
		</div>
	</div>
</form>
