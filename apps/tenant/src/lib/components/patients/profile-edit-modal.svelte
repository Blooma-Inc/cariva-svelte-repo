<script lang="ts">
	import { untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import Plus from '@lucide/svelte/icons/plus';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import {
		profileEditSession,
		profileSections,
		type ProfileEditorSection
	} from '$lib/utils/patient-profile-edit';
	import { usePatientProfile } from '$lib/hooks/patients/use-patient-profile';
	import { patients } from '$lib/hooks/patients/fetch-key-factory';
	import { parseError } from '$lib/utils/errorHandler';
	import RecordForm from './profile-record-form.svelte';
	const { AppStore, PatientProfileStore: mutation } = stores;
	const context = untrack(() => $state.snapshot(AppStore.patientProfileEditModal));
	const session = untrack(() => profileEditSession(stores));
	const tenant = untrack(() => AppStore.currentTenant.uid ?? '');
	const query = usePatientProfile(context.patient_uid, context.link_uid, session);
	const client = useQueryClient();
	const allowed = $derived(!!session && session === profileEditSession(stores));
	let selected = $state<{
		section: ProfileEditorSection;
		revision: number;
		record?: PatientProfileRecord;
	} | null>(null);
	let removal = $state<{
		section: PatientProfileSection;
		revision: number;
		record: PatientProfileRecord;
	} | null>(null);
	mutation.resetError();
	function close() {
		if (!mutation.busy)
			AppStore.toggleModals({ name: AppModals.PATIENT_PROFILE_EDIT_MODAL, open: false });
	}
	function back() {
		selected = null;
		removal = null;
		mutation.error = '';
	}
	async function reload() {
		back();
		const result = await query.refetch();
		if (result.isSuccess) mutation.resetError();
	}
	async function save(
		values: Record<string, string | number | boolean | null> | undefined = undefined
	) {
		if (!query.data || !allowed || mutation.busy) return;
		const base = {
			expected_revision: removal?.revision ?? selected?.revision ?? query.data.revision
		};
		const patch = removal
			? {
					...base,
					operations: [
						{
							operation: 'remove' as const,
							section: removal.section,
							record_uid: removal.record.uid
						}
					]
				}
			: selected?.section === 'personal_detail'
				? { ...base, personal_detail: values as PatientProfileItem['personal_detail'] }
				: selected && values
					? {
							...base,
							operations: [
								{
									operation: selected.record ? ('update' as const) : ('add' as const),
									section: selected.section as PatientProfileSection,
									...(selected.record ? { record_uid: selected.record.uid } : {}),
									values
								}
							]
						}
					: null;
		if (!patch) return;
		const result = await mutation.save(context.patient_uid, context.link_uid, session, patch);
		if (!result) return;
		if (allowed) close();
		await client.invalidateQueries({ queryKey: patients.all(tenant) });
	}
	function summary(record: PatientProfileRecord) {
		if ('full_name' in record) return record.full_name;
		if ('address' in record) return record.address;
		if ('insurance_type' in record) return record.provider_name || record.insurance_type;
		return record.primary_phone || record.email || record.secondary_phone || '-';
	}
</script>

<SheetModal isOpen={AppStore.isOpen.PATIENT_PROFILE_EDIT_MODAL} closeModal={close}>
	<SheetContent
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
		onInteractOutside={(event) => {
			if (mutation.busy) event.preventDefault();
		}}
		onEscapeKeydown={(event) => {
			if (mutation.busy) event.preventDefault();
		}}
	>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle
				>{selected ? profileSections[selected.section] : 'Update patient details'}</SheetTitle
			><SheetDescription
				>These details belong to your organisation. Shared identity changes require a correction
				request.</SheetDescription
			></SheetHeader
		>
		{#if !allowed}<EmptyState
				compact
				title="Patient editing unavailable"
				description="Your session or profile editing permission changed."
			/>
		{:else if query.isPending}<div
				class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6"
				aria-label="Loading patient profile"
			>
				{#each Object.keys(profileSections) as section (section)}<Card class="gap-3 p-4"
						><Skeleton class="h-5 w-40" /><Skeleton class="h-10 w-full" /></Card
					>{/each}
			</div>
		{:else if query.isError}<EmptyState
				compact
				kind="error"
				title="Unable to load profile"
				description={parseError(query.error)}
				onAction={() => {
					void reload();
				}}
			/>
		{:else if query.data}
			{#if query.data.legacy_reconciliation_required}<p
					class="rounded-lg border bg-muted p-3 text-sm"
				>
					Some older details need reconciliation. Only details owned by your organisation are shown
					here.
				</p>{/if}
			{#if mutation.error}<div role="alert" class="shrink-0 space-y-2 text-sm text-destructive">
					<p>{mutation.error}</p>
					{#if mutation.conflict}<Button
							variant="secondary"
							onclick={() => {
								void reload();
							}}>Reload profile</Button
						>{/if}
				</div>{/if}
			{#if removal}<div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
					<p>
						Remove “{summary(removal.record)}” from {profileSections[
							removal.section
						].toLowerCase()}?
					</p>
				</div>
				<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
					<Button variant="secondary" onclick={back} disabled={mutation.busy}>Keep record</Button
					><Button
						variant="destructive"
						disabled={mutation.busy || mutation.conflict}
						onclick={() => {
							void save();
						}}>{mutation.busy ? 'Removing…' : 'Remove record'}</Button
					>
				</div>
			{:else if selected}<RecordForm
					section={selected.section}
					record={selected.section === 'personal_detail'
						? query.data.data.personal_detail
						: selected.record}
					busy={mutation.busy}
					blocked={mutation.conflict}
					onSave={save}
					onBack={back}
				/>
			{:else}<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
					{#each Object.entries(profileSections) as [section, label] (section)}
						<Card class="gap-3 p-4"
							><div class="flex items-center justify-between gap-3">
								<h2 class="text-sm font-semibold">{label}</h2>
								<Button
									variant="secondary"
									size="sm"
									disabled={mutation.conflict}
									onclick={() => {
										selected = {
											section: section as ProfileEditorSection,
											revision: query.data!.revision
										};
									}}
									>{#if section === 'personal_detail'}<Pencil class="size-3" />Edit{:else}<Plus
											class="size-3"
										/>Add{/if}</Button
								>
							</div>
							{#if section === 'personal_detail'}<p class="text-sm text-muted-foreground">
									Nationality, origin, occupation and other personal details.
								</p>
							{:else}{#each query.data.data[section as PatientProfileSection] as record (record.uid)}<div
										class="flex items-center gap-2 border-t pt-3"
									>
										<p class="min-w-0 flex-1 truncate text-sm">{summary(record)}</p>
										<Button
											variant="secondary"
											size="icon"
											aria-label={`Edit ${summary(record)}`}
											disabled={mutation.conflict}
											onclick={() => {
												selected = {
													section: section as PatientProfileSection,
													revision: query.data!.revision,
													record
												};
											}}><Pencil class="size-3" /></Button
										><Button
											variant="destructive"
											size="icon"
											aria-label={`Remove ${summary(record)}`}
											disabled={mutation.conflict}
											onclick={() => {
												removal = {
													section: section as PatientProfileSection,
													revision: query.data!.revision,
													record
												};
											}}><Trash2 class="size-3" /></Button
										>
									</div>{:else}<p class="text-sm text-muted-foreground">
										No records added yet.
									</p>{/each}{/if}
						</Card>
					{/each}
				</div>
				<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
					<Button variant="secondary" onclick={close}>Done</Button>
				</div>{/if}
		{/if}
	</SheetContent>
</SheetModal>
