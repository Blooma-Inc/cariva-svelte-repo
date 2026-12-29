<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { refreshAdmissionViews } from '$lib/hooks/admissions/refresh-admission-views';
	import { admissionAttending, admissionBed, admissionPatient } from '$lib/utils/admissions';
	import AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import AdmissionSheet from './admission-sheet.svelte';
	import AttendingForm from './attending-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.attendingModal)!);
	const item = context.item;
	const mutation = new AdmissionEditorStore(stores, context, 'attending');
	const client = useQueryClient();
	let dirty = $state(false);
	onDestroy(() => mutation.clear());
	function close() {
		stores.AppStore.toggleModals({ name: AppModals.ATTENDING_MODAL, open: false });
	}
	async function submit(attempt: AdmissionAttempt | undefined = undefined) {
		const saved = await mutation.submit(attempt);
		if (saved) {
			toast.success(
				`The attending doctor for ${admissionPatient(item)} is now ${admissionAttending(saved)}.`
			);
			close();
		}
		if (saved || mutation.error) await refreshAdmissionViews(client, context);
	}
</script>

<AdmissionSheet
	isOpen={stores.AppStore.isOpen.ATTENDING_MODAL}
	title="Change attending doctor"
	description={[admissionPatient(item), admissionBed(item) || 'No bed assigned'].join(' · ')}
	{mutation}
	{dirty}
	onRetry={() => {
		void submit();
	}}
	onClose={close}
>
	{#snippet children(requestClose)}<AttendingForm
			scope={context}
			{item}
			{mutation}
			onSave={(attending) =>
				submit({
					operation: 'attending',
					key: crypto.randomUUID(),
					item: $state.snapshot(item),
					payload: { attending_uid: attending, expected_attending_uid: item.attending_uid }
				})}
			onCancel={requestClose}
			onDirty={(value) => (dirty = value)}
		/>{/snippet}
</AdmissionSheet>
