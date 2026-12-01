<script lang="ts">
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import { stores } from '$lib/store/index.svelte';
	import {
		SheetContent,
		SheetDescription,
		SheetHeader,
		SheetTitle
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { AppModals } from '$lib/store/app/modal-types';
	import PermissionsOverrideForm from '$lib/components/permissions-override-form/index.svelte';
	const { AppStore } = stores;
	let dirty = $state(false);
	let busy = $state(false);
	let discardPrompt = $state(false);
	function close() {
		AppStore.toggleModals({ name: AppModals.STAFF_PERMISSION_OVERRIDE_MODAL, open: false });
	}
	function handleClose() {
		if (busy) return;
		if (dirty) discardPrompt = true;
		else close();
	}
</script>

<SheetModal isOpen={AppStore.isOpen.STAFF_PERMISSION_OVERRIDE_MODAL} closeModal={handleClose}>
	<SheetContent
		side="right"
		onEscapeKeydown={(event) => {
			event.preventDefault();
			handleClose();
		}}
		onInteractOutside={(event) => event.preventDefault()}
		class="flex h-svh w-full! max-w-[100rem]! flex-col overflow-hidden md:w-[96vw]!"
	>
		<SheetHeader
			><SheetTitle>Permissions &amp; access</SheetTitle><SheetDescription
				>Review role defaults and manage overrides for this staff member.</SheetDescription
			></SheetHeader
		>
		{#if discardPrompt}<div
				class="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/5 p-3"
				role="alert"
			>
				<p class="text-sm">Discard your unsaved permission changes?</p>
				<div class="flex gap-2">
					<Button
						variant="secondary"
						onclick={() => {
							discardPrompt = false;
						}}>Keep editing</Button
					><Button variant="destructive" onclick={close}>Discard changes</Button>
				</div>
			</div>{/if}
		<section class="flex min-h-0 flex-1 flex-col overflow-hidden p-2">
			{#key AppStore.userModal.user_uid}<PermissionsOverrideForm
					userUid={AppStore.userModal.user_uid}
					onClose={handleClose}
					bind:dirty
					bind:busy
				/>{/key}
		</section>
	</SheetContent>
</SheetModal>
