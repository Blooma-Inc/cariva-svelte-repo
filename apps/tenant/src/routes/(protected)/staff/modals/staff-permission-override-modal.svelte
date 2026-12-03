<script lang="ts">
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import { stores } from '$lib/store/index.svelte';
	import {
		SheetContent,
		SheetDescription,
		SheetHeader,
		SheetTitle
	} from '@cariva/ui/components/ui/sheet/index.js';
	import X from '@lucide/svelte/icons/x';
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
		showCloseButton={false}
		onEscapeKeydown={(event) => {
			event.preventDefault();
			handleClose();
		}}
		onInteractOutside={(event) => event.preventDefault()}
		class="flex h-dvh w-full! max-w-[100rem]! flex-col gap-0 overflow-hidden p-0 md:w-[96vw]!"
	>
		<Button
			variant="ghost"
			size="icon-sm"
			class="absolute top-2 right-2"
			aria-label="Close permissions"
			disabled={busy}
			onclick={handleClose}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>Permissions &amp; access</SheetTitle><SheetDescription
				>Review role defaults and manage overrides for this staff member.</SheetDescription
			></SheetHeader
		>
		{#if discardPrompt}<div
				class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-warning/30 bg-warning/5 p-3"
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
		<section class="flex min-h-0 flex-1 flex-col overflow-hidden">
			{#key AppStore.userModal.user_uid}<PermissionsOverrideForm
					userUid={AppStore.userModal.user_uid}
					onClose={handleClose}
					bind:dirty
					bind:busy
				/>{/key}
		</section>
	</SheetContent>
</SheetModal>
