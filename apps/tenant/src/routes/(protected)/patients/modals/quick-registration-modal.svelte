<script lang="ts">
	import { untrack } from 'svelte';
	import DialogModal from '$lib/atoms/parent-modals/dialogModal.svelte';
	import {
		DialogContent,
		DialogHeader,
		DialogTitle,
		DialogDescription,
		DialogFooter
	} from '@cariva/ui/components/ui/dialog/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import X from '@lucide/svelte/icons/x';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { canQuickRegister, patientSession } from '$lib/utils/patient-registration';
	import NewPatientForm from '../register/components/new-patient-form.svelte';
	const { AppStore, PatientStore } = stores;
	const session = untrack(() => AppStore.quickRegistrationModal.session);
	const allowed = $derived(
		!!session && session === patientSession(stores) && canQuickRegister(stores)
	);
	function close() {
		if (!PatientStore.busy)
			AppStore.toggleModals({ name: AppModals.QUICK_REGISTRATION_MODAL, open: false });
	}
</script>

<DialogModal isOpen={AppStore.isOpen.QUICK_REGISTRATION_MODAL} closeModal={close}>
	<DialogContent
		class="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2"
		onInteractOutside={(event) => {
			if (PatientStore.busy) event.preventDefault();
		}}
		onEscapeKeydown={(event) => {
			if (PatientStore.busy) event.preventDefault();
		}}
	>
		<DialogHeader class="shrink-0 border-b p-2 pr-12"
			><DialogTitle>Quick registration</DialogTitle><DialogDescription
				>Essential identity details for a walk-in or appointment. We’ll check for an existing
				patient first.</DialogDescription
			></DialogHeader
		>
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
			{#if allowed}{#key session}<NewPatientForm
						embedded
						onNavigate={close}
					/>{/key}{:else}<EmptyState
					compact
					title="Registration access restricted"
					description="Your session or registration permissions changed. Close this window and try again in your current tenant."
				/>{/if}
		</div>
		<DialogFooter class="shrink-0 border-t p-4 sm:p-6"
			><Button variant="secondary" disabled={PatientStore.busy} onclick={close}
				><X class="size-3" aria-hidden="true" />Close</Button
			></DialogFooter
		>
	</DialogContent>
</DialogModal>
