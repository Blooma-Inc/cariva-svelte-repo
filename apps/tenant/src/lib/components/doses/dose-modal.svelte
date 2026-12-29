<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { refreshDoseViews } from '$lib/hooks/doses/refresh-dose-views';
	import { canRecordDoses, doseDay, doseOutcomes } from '$lib/utils/doses';
	import { patientAge } from '$lib/utils/patient-profile';
	import { bedLabel } from '$lib/utils/round';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import DoseEditorStore from '$lib/store/doses/editor.svelte';
	import AdmissionSheet from '$lib/components/admissions/admission-sheet.svelte';
	import AlreadyRecorded from './already-recorded.svelte';
	import PatientStrip from './patient-strip.svelte';
	import RecordDoseForm from './record-dose-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.doseModal)! as DoseContext);
	const { item, outcome } = context;
	const titles: Record<DoseOutcome, string> = {
		given: 'Give dose',
		withheld: 'Withhold dose',
		refused: 'Dose refused',
		missed: 'Dose missed'
	};
	const mutation = new DoseEditorStore(stores, context, () => canRecordDoses(stores, context));
	const client = useQueryClient();
	let dirty = $state(false);
	let saved = $state(false);
	const taken = $derived(mutation.code === 'ADMINISTRATION_ALREADY_RECORDED');
	onDestroy(() => mutation.clear());
	function close() {
		stores.AppStore.toggleModals({ name: AppModals.DOSE_MODAL, open: false });
		if (context.visit) openEncounter('prescriptions');
	}
	function openEncounter(tab: 'allergies' | 'prescriptions' | 'medication-chart') {
		stores.AppStore.toggleModals({
			name: AppModals.ENCOUNTER_DETAILS_MODAL,
			open: true,
			branch_uid: context.branchUid,
			encounter_uid: item.encounter_uid,
			tab
		});
	}
	async function submit(attempt: DoseAttempt | undefined = undefined) {
		saved = !!(await mutation.submit(attempt));
		if (saved) toast.success(`Dose saved as ${doseOutcomes[outcome].toLowerCase()}.`);
		if (saved || mutation.error) await refreshDoseViews(client, context);
		if (saved) close();
	}
</script>

<AdmissionSheet
	isOpen={stores.AppStore.isOpen.DOSE_MODAL}
	title={titles[outcome]}
	{mutation}
	dirty={dirty && !taken && !saved}
	recheck={context.visit ? 'the medication chart' : 'the medication round'}
	onRetry={() => void submit()}
	onClose={close}
>
	{#snippet banner()}<PatientStrip
			scope={context}
			patientUid={item.patient.uid}
			name={item.patient.display_name}
			detail={context.visit
				? item.patient.patient_no
				: [
						item.patient.patient_no,
						snakeCaseToSentenceCase(context.item.patient.gender),
						patientAge(context.item.patient, doseDay(new Date().toISOString(), context.timezone))
					].join(' · ')}
			place={context.visit ? '' : bedLabel(context.item, true)}
		/>{/snippet}
	{#snippet children(requestClose)}{#if taken}<AlreadyRecorded
				{context}
				onChart={() => {
					close();
					openEncounter('medication-chart');
				}}
				onBack={close}
			/>{:else}<RecordDoseForm
				{context}
				{mutation}
				{saved}
				onSave={(payload) =>
					submit({
						operation: 'record',
						key: crypto.randomUUID(),
						encounterUid: item.encounter_uid,
						prescriptionUid: item.prescription_uid,
						payload
					})}
				onCancel={requestClose}
				onDirty={(value) => (dirty = value)}
				onAllergies={() => openEncounter('allergies')}
			/>{/if}{/snippet}
</AdmissionSheet>
