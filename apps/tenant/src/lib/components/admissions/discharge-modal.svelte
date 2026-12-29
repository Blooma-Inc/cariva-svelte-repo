<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { refreshAdmissionViews } from '$lib/hooks/admissions/refresh-admission-views';
	import { canReadEncounters } from '$lib/utils/encounter-workspace';
	import { admissionBed, admissionPatient } from '$lib/utils/admissions';
	import AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import AdmissionSheet from './admission-sheet.svelte';
	import DischargeForm from './discharge-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.dischargeModal)!);
	const item = context.item;
	const mutation = new AdmissionEditorStore(stores, context, 'discharge');
	const client = useQueryClient();
	let dirty = $state(false);
	const canOpenStay = $derived(canReadEncounters(stores, context.branchUid));
	onDestroy(() => mutation.clear());
	function openEncounter(uid: string, tab: 'overview' | 'notes' = 'overview') {
		if (canOpenStay)
			stores.AppStore.toggleModals({
				name: AppModals.ENCOUNTER_DETAILS_MODAL,
				open: true,
				branch_uid: context.branchUid,
				encounter_uid: uid,
				tab
			});
	}
	function close() {
		stores.AppStore.toggleModals({ name: AppModals.DISCHARGE_MODAL, open: false });
		if (context.fromStay) openEncounter(item.encounter_uid);
	}
	async function submit(attempt: AdmissionAttempt | undefined = undefined) {
		const saved = await mutation.submit(attempt);
		if (saved) {
			toast.success(`${admissionPatient(item)} was discharged.`);
			close();
		}
		if (saved || mutation.error) await refreshAdmissionViews(client, context);
	}
</script>

<AdmissionSheet
	isOpen={stores.AppStore.isOpen.DISCHARGE_MODAL}
	title="Discharge patient"
	description={[admissionPatient(item), admissionBed(item) || 'No bed assigned'].join(' · ')}
	{mutation}
	{dirty}
	onRetry={() => {
		void submit();
	}}
	onClose={close}
>
	{#snippet children(requestClose)}<DischargeForm
			{item}
			{mutation}
			onSave={(outcome) =>
				submit({
					operation: 'discharge',
					key: crypto.randomUUID(),
					item: $state.snapshot(item),
					payload: { discharge_disposition: outcome }
				})}
			onCancel={requestClose}
			onDirty={(value) => (dirty = value)}
			onSession={canOpenStay ? openEncounter : undefined}
			onNotes={canOpenStay && stores.PermissionStore.can(PERMISSIONS.CLINICAL_NOTES_READ)
				? () => openEncounter(item.encounter_uid, 'notes')
				: undefined}
		/>{/snippet}
</AdmissionSheet>
