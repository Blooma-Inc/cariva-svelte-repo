<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { refreshAdmissionViews } from '$lib/hooks/admissions/refresh-admission-views';
	import { canReadEncounters } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import AdmissionSheet from './admission-sheet.svelte';
	import AdmitForm from './admit-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.admitModal)!);
	const mutation = new AdmissionEditorStore(stores, context, 'admit');
	const client = useQueryClient();
	let dirty = $state(false);
	const canReadVisits = $derived(canReadEncounters(stores, context.branchUid));
	const canReadNotes = $derived(
		canReadVisits && stores.PermissionStore.can(PERMISSIONS.CLINICAL_NOTES_READ)
	);
	const visits = useEncounterRead<EncounterItem[]>(
		() => context.branchUid,
		'list',
		() => ({ patient_uid: context.patientUid, status: 'in_progress', limit: 10, offset: 0 }),
		() => '',
		() => mutation.allowed
	);
	const open = $derived(
		(visits.data?.data ?? []).filter(
			(item) =>
				item.patient_uid === context.patientUid &&
				item.status === 'in_progress' &&
				!item.part_of_encounter_uid
		)
	);
	const stay = $derived(open.find((item) => item.encounter_class === 'inpatient'));
	const visit = $derived(open.length === 1 && !stay ? open[0] : null);
	const blocked = $derived.by(() => {
		if (mutation.pending) return null;
		if (stay)
			return {
				title: 'This patient is already admitted',
				description: `The hospital stay ${stay.encounter_no} is still open.`,
				items: [stay]
			};
		if (open.length > 1)
			return {
				title: 'This patient has more than one open visit',
				description: 'Close the visits that are not needed, then admit from the one that is left.',
				items: open
			};
		if (visit && !stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CLOSE))
			return {
				title: 'This patient has an open visit',
				description: `Close visit ${visit.encounter_no} first, or ask a doctor to admit the patient.`,
				items: []
			};
		return null;
	});
	onDestroy(() => mutation.clear());
	function openEncounter(uid: string, tab: 'overview' | 'notes' = 'overview') {
		if (canReadVisits)
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: context.branchUid,
				encounter_uid: uid,
				tab
			});
	}
	function close() {
		stores.AppStore.toggleModals({ name: AppModals.ADMIT_MODAL, open: false });
		if (context.encounterUid) openEncounter(context.encounterUid);
	}
	async function submit(attempt: AdmissionAttempt | undefined = undefined) {
		const admission = await mutation.submit(attempt);
		if (admission) {
			toast.success(`${context.patientName} was admitted.`);
			stores.AppStore.toggleModals({ name: AppModals.ADMIT_MODAL, open: false });
			openEncounter(admission.encounter_uid);
		}
		if (admission || mutation.error) await refreshAdmissionViews(client, context);
	}
	async function save(payload: CreateAdmissionPayload) {
		await submit({ operation: 'admit', key: crypto.randomUUID(), payload });
	}
</script>

<AdmissionSheet
	isOpen={stores.AppStore.isOpen.ADMIT_MODAL}
	title="Admit patient"
	description={`${context.patientName} · ${context.patientNo}`}
	{mutation}
	{dirty}
	onRetry={() => {
		void submit();
	}}
	onClose={close}
>
	{#snippet children(requestClose)}
		{#if canReadVisits && visits.isPending}<div
				class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
				role="status"
				aria-label="Checking for an open visit"
			>
				<Skeleton class="h-20 w-full" /><Skeleton class="h-14 w-full sm:h-16" /><Skeleton
					class="h-14 w-full sm:h-16"
				/><Skeleton class="h-24 w-full" />
			</div>
		{:else if canReadVisits && !visits.data}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<EmptyState
					compact
					kind="error"
					title="Couldn’t check for an open visit"
					description={parseError(visits.error)}
					onAction={() => {
						void visits.refetch();
					}}
				/>
			</div>
		{:else if blocked}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<EmptyState compact bordered title={blocked.title} description={blocked.description}>
					{#snippet actions()}{#each blocked?.items ?? [] as item (item.uid)}<Button
								variant="outline"
								onclick={() => openEncounter(item.uid)}>Open {item.encounter_no}</Button
							>{/each}{/snippet}
				</EmptyState>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button size="lg" variant="secondary" onclick={close}>Close</Button>
			</div>
		{:else}<AdmitForm
				{context}
				{visit}
				{mutation}
				onSave={save}
				onCancel={requestClose}
				onDirty={(value) => (dirty = value)}
				onNotes={visit && canReadNotes ? () => openEncounter(visit.uid, 'notes') : undefined}
			/>{/if}
	{/snippet}
</AdmissionSheet>
