<script lang="ts" module>
	import { z } from 'zod';

	export const EncounterFormSchema = z.object({
		branch_uid: z.uuid('Select a branch.'),
		encounter_class: z.enum(['outpatient', 'emergency']),
		encounter_types: z.array(z.string()),
		reason_for_visit: z.string().trim()
	});

	export type TEncounterFormSchema = z.infer<typeof EncounterFormSchema>;
</script>

<script lang="ts">
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useQueryClient } from '@tanstack/svelte-query';
	import * as Dialog from '@cariva/ui/components/ui/dialog/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { tenant } from '$lib/hooks/tenant/fetch-key-factory';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { useFetchEncounterTypes } from '$lib/hooks/encounters/use-fetch-encounter-types';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { AppModals } from '$lib/store/app/modal-types';
	import DialogModal from '$lib/atoms/parent-modals/dialogModal.svelte';
	import { encounterBranch, canReadEncounters } from '$lib/utils/encounter-workspace';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { stores } from '$lib/store/index.svelte';
	import { parseError } from '$lib/utils/errorHandler';

	const { AppStore, EncounterStore, PermissionStore } = stores;
	const context = $state.snapshot(AppStore.encounterModal);
	const assignment = stores.AuthStore.user.branch_assignments?.find(
		(item) => !item.revoked_at && item.branch.uid === encounterBranch(stores)?.branch_uid
	);
	const initialBranchUid = context.branch_uid || assignment?.branch.uid || '';
	const branchName = context.branch_name || assignment?.branch.name || '';
	let branchSearch = $state('');
	const debouncedBranch = useDebounce(() => branchSearch.trim());
	const branchesQuery = useSelectPages<TenantBranchItem>(
		() => tenant.getTenantBranches({ q: debouncedBranch.value || undefined, limit: 10, offset: 0 }),
		() =>
			!initialBranchUid &&
			PermissionStore.can(PERMISSIONS.BRANCHES_READ) &&
			PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE)
	);
	const branchOptions = $derived(
		branchesQuery.data?.pages
			.flatMap((page) => page.data)
			.map((branch) => ({ value: branch.uid, label: branch.name, disabled: !branch.is_active })) ??
			[]
	);

	const saving = $derived(EncounterStore.loaders.isEncounterLoading);
	const canWrite = $derived(PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE));
	const client = useQueryClient();
	const types = useFetchEncounterTypes(() => AppStore.isOpen.ENCOUNTER_FORM_MODAL);
	const careSettings = [
		{ value: 'outpatient', label: 'Outpatient', enable: true },
		{ value: 'emergency', label: 'Emergency', enable: true }
	];
	EncounterStore.errors.isEncounterLoading = '';

	function handleClose() {
		if (saving) return;
		AppStore.toggleModals({ name: AppModals.ENCOUNTER_FORM_MODAL, open: false });
	}

	const form = superForm<TEncounterFormSchema>(
		{
			branch_uid: initialBranchUid,
			encounter_class: 'outpatient',
			encounter_types: [],
			reason_for_visit: ''
		},
		{
			SPA: true,
			dataType: 'json',
			resetForm: false,
			validators: zod4Client(EncounterFormSchema),
			onUpdated: async ({ form: updated }) => {
				if (!updated.valid || !canWrite) return;
				const tenantUid = stores.AuthStore.user.tenant_uid;
				const branch = updated.data.branch_uid;
				const patient = context.patient_uid;
				await EncounterStore.createEncounter(
					branch,
					{
						patient_uid: patient,
						encounter_class: updated.data.encounter_class,
						encounter_types: PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ)
							? [...updated.data.encounter_types]
							: [],
						reason_for_visit: updated.data.reason_for_visit.trim() || null
					},
					(item) => {
						void client.invalidateQueries({
							queryKey: encounters.all(tenantUid, branch)
						});
						AppStore.toggleModals({ name: AppModals.ENCOUNTER_FORM_MODAL, open: false });
						if (canReadEncounters(stores, branch))
							AppStore.toggleModals({
								name: AppModals.ENCOUNTER_DETAILS_MODAL,
								open: true,
								branch_uid: branch,
								encounter_uid: item.uid
							});
					}
				);
			}
		}
	);
	const { form: formData, enhance } = form;
</script>

<DialogModal isOpen={AppStore.isOpen.ENCOUNTER_FORM_MODAL} closeModal={handleClose}>
	<Dialog.Content
		class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2"
		showCloseButton={!saving}
		onInteractOutside={(event) => {
			if (saving) event.preventDefault();
		}}
		onEscapeKeydown={(event) => {
			if (saving) event.preventDefault();
		}}
	>
		<Dialog.Header class="shrink-0 border-b p-2 pr-12"
			><Dialog.Title>Create encounter</Dialog.Title><Dialog.Description
				>{branchName
					? `Start a visit at ${branchName}.`
					: 'Choose a branch to start a visit.'}</Dialog.Description
			></Dialog.Header
		>
		<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
			<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
				<fieldset disabled={saving || !canWrite} class="flex flex-col gap-5">
					{#if !initialBranchUid}
						{#if PermissionStore.can(PERMISSIONS.BRANCHES_READ)}
							<FormField {form} name="branch_uid"
								><SearchableSelectField
									label="Branch"
									placeholder="Select branch"
									options={branchOptions}
									bind:value={$formData.branch_uid}
									required
									filterMode="remote"
									search={branchSearch}
									onSearchChange={(next) => (branchSearch = next)}
									isLoading={branchesQuery.isPending && !branchSearch.trim()}
									isSearching={branchSearch.trim() !== debouncedBranch.value ||
										(branchesQuery.isFetching && !branchesQuery.isFetchingNextPage)}
									isLoadingMore={branchesQuery.isFetchingNextPage}
									hasMore={!!branchesQuery.hasNextPage}
									onLoadMore={() => {
										void branchesQuery.fetchNextPage();
									}}
									error={branchesQuery.isError ? parseError(branchesQuery.error) : ''}
									onRetry={() => {
										if (branchesQuery.isFetchNextPageError) void branchesQuery.fetchNextPage();
										else void branchesQuery.refetch();
									}}
								/></FormField
							>
						{:else}
							<Paragraph size="sm"
								>Ask your administrator to assign you to a branch to create encounters.</Paragraph
							>
						{/if}
					{/if}
					<FormField {form} name="encounter_class">
						<SelectField
							label="Care setting"
							placeholder="Select care setting"
							type="single"
							selectables={careSettings}
							bind:value={$formData.encounter_class}
							required
						/>
					</FormField>
					{#if stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ)}
						<fieldset disabled={saving} class="space-y-2">
							<legend class="mb-2 text-sm font-medium"
								>Encounter types <span class="font-normal text-muted-foreground">(optional)</span
								></legend
							>
							{#if types.status === 'pending'}<Paragraph size="sm" muted
									>Loading encounter types…</Paragraph
								>
							{:else if types.status === 'error'}<EmptyState
									compact
									kind="error"
									title="Couldn’t load encounter types"
									description={parseError(types.error)}
									onAction={() => {
										void types.refetch();
									}}
								/>
							{:else}
								<div class="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
									{#each types.data ?? [] as item (item.value)}
										<FormField {form} name="encounter_types">
											<CheckField
												label={item.label}
												aria-label={item.label}
												bind:checked={
													() => $formData.encounter_types.includes(item.value),
													(checked: boolean) => {
														$formData.encounter_types = checked
															? [...$formData.encounter_types, item.value]
															: $formData.encounter_types.filter((value) => value !== item.value);
													}
												}
											/>
										</FormField>
									{/each}
								</div>
							{/if}
						</fieldset>
					{/if}
					<FormField {form} name="reason_for_visit">
						<TextareaField
							label="Reason for visit (optional)"
							bind:value={$formData.reason_for_visit}
							rows={3}
						/>
					</FormField>
				</fieldset>
				{#if EncounterStore.errors.isEncounterLoading}
					<p role="alert" class="text-sm text-destructive">
						{EncounterStore.errors.isEncounterLoading}
					</p>
				{/if}
			</div>
			<Dialog.Footer class="shrink-0 border-t p-4 sm:p-6"
				><Button type="button" variant="outline" disabled={saving} onclick={handleClose}
					>Cancel</Button
				><Button
					type="submit"
					disabled={saving || !canWrite || !$formData.branch_uid}
					isLoading={saving}>Start encounter</Button
				></Dialog.Footer
			>
		</form>
	</Dialog.Content>
</DialogModal>
