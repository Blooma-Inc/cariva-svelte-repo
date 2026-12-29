<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { refreshDoseViews } from '$lib/hooks/doses/refresh-dose-views';
	import { canCorrectDose, canRecordDoses } from '$lib/utils/doses';
	import DoseEditorStore from '$lib/store/doses/editor.svelte';
	import AdmissionSheet from '$lib/components/admissions/admission-sheet.svelte';
	import CorrectDoseForm from './correct-dose-form.svelte';
	import PatientStrip from './patient-strip.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.doseCorrectionModal)!);
	const mutation = new DoseEditorStore(stores, context, () =>
		canCorrectDose(stores, context, context.item)
	);
	const client = useQueryClient();
	let dirty = $state(false);
	onDestroy(() => mutation.clear());
	function close() {
		stores.AppStore.toggleModals({ name: AppModals.DOSE_CORRECTION_MODAL, open: false });
	}
	async function submit(attempt: DoseAttempt | undefined = undefined) {
		const saved = await mutation.submit(attempt);
		if (saved) {
			toast.success('The entry was corrected.');
			close();
		}
		if (saved || mutation.error) await refreshDoseViews(client, context);
	}
</script>

<AdmissionSheet
	isOpen={stores.AppStore.isOpen.DOSE_CORRECTION_MODAL}
	title="Correct entry"
	{mutation}
	{dirty}
	recheck="the medication chart"
	onRetry={() => void submit()}
	onClose={close}
>
	{#snippet banner()}<PatientStrip
			scope={context}
			patientUid={context.patientUid}
			name={context.patientName}
			detail={context.patientNo}
		/>{/snippet}
	{#snippet children(requestClose)}<CorrectDoseForm
			{context}
			canReplace={canRecordDoses(stores, context) && !!context.item.prescription_revision}
			{mutation}
			onSave={(payload) =>
				submit({
					operation: 'correct',
					key: crypto.randomUUID(),
					item: $state.snapshot(context.item),
					payload
				})}
			onCancel={requestClose}
			onDirty={(value) => (dirty = value)}
		/>{/snippet}
</AdmissionSheet>
