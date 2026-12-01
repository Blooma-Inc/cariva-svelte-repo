<script lang="ts">
	import DialogModal from '$lib/atoms/parent-modals/dialogModal.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { stores } from '$lib/store/index.svelte';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import {
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle,
		DialogDescription
	} from '@cariva/ui/components/ui/dialog/index.js';

	const { AppStore, AuthStore } = stores;

	const handleClose = () => {
		AppStore.toggleModals({ name: AppModals.REQUEST_EMAIL_VERIFICATION_MODAL, open: false });
	};
</script>

<DialogModal isOpen={AppStore.isOpen.REQUEST_EMAIL_VERIFICATION_MODAL} closeModal={handleClose}>
	<DialogContent showCloseButton={false} onInteractOutside={(e) => e.preventDefault()}>
		<DialogHeader>
			<DialogTitle>Verify Email</DialogTitle>
			<DialogDescription>Request new verification link in your inbox.</DialogDescription>
		</DialogHeader>

		<DialogFooter>
			<Button
				class="w-full"
				size="lg"
				disabled={AuthStore.loaders.isVerifyingEmail}
				isLoading={AuthStore.loaders.isVerifyingEmail}
				onclick={() => {
					AuthStore.resendEmailVerification(handleClose);
				}}>Request new link</Button
			>
		</DialogFooter>
	</DialogContent>
</DialogModal>
