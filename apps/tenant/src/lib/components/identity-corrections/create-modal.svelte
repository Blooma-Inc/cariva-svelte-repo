<script lang="ts">
	import { untrack } from 'svelte';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useFetchPatient } from '$lib/hooks/patients/use-fetch-patient';
	import { correctionActionLabel, correctionSession } from '$lib/utils/identity-corrections';
	import ProposalForm from './proposal-form.svelte';
	const patient = untrack(() => stores.AppStore.identityCorrectionCreateModal.patient_uid);
	const session = untrack(() => correctionSession(stores));
	const query = useFetchPatient(() => patient);
	const allowed = $derived(
		!!session &&
			session === correctionSession(stores) &&
			stores.PermissionStore.can(PERMISSIONS.CORRECTIONS_CREATE)
	);
	let busy = $state(false);
	function close() {
		if (!busy)
			stores.AppStore.toggleModals({
				name: AppModals.IDENTITY_CORRECTION_CREATE_MODAL,
				open: false
			});
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.IDENTITY_CORRECTION_CREATE_MODAL} closeModal={close}
	><SheetContent
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
		onInteractOutside={(event) => {
			if (busy) event.preventDefault();
		}}
		onEscapeKeydown={(event) => {
			if (busy) event.preventDefault();
		}}
		><SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>{correctionActionLabel(stores)}</SheetTitle><SheetDescription
				>Correct a wrong name, date of birth, gender or NIN.</SheetDescription
			></SheetHeader
		>
		{#if !allowed}<EmptyState
				compact
				title="Correction request access restricted"
				description="Your session or permission changed."
			/>{:else if query.isPending}<div class="space-y-4">
				<Skeleton class="h-10 w-full" /><Skeleton class="h-56 w-full" /><Skeleton
					class="h-20 w-full"
				/>
			</div>{:else if query.isError && !query.data}<EmptyState
				compact
				kind="error"
				title="Unable to load patient identity"
				onAction={() => {
					void query.refetch();
				}}
			/>{:else if query.data}<ProposalForm
				patient={query.data}
				bind:busy
				onClose={() =>
					stores.AppStore.toggleModals({
						name: AppModals.IDENTITY_CORRECTION_CREATE_MODAL,
						open: false
					})}
			/>{/if}
	</SheetContent></SheetModal
>
