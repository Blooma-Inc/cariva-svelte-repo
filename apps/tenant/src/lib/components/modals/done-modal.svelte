<script lang="ts">
	import DialogModal from '$lib/atoms/parent-modals/dialogModal.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { stores } from '$lib/store/index.svelte';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import {
		DialogContent,
		DialogHeader,
		DialogTitle,
		DialogDescription
	} from '@cariva/ui/components/ui/dialog/index.js';

	import DoorOpenIcon from '@lucide/svelte/icons/door-open';

	const { AppStore } = stores;

	const handleClose = () => {
		AppStore.toggleModals({ name: AppModals.DONE, open: false });
	};
</script>

<DialogModal isOpen={AppStore.isOpen.DONE} closeModal={handleClose}>
	<DialogContent>
		<DialogHeader>
			<div class="my-14 flex w-full flex-col items-center justify-center gap-8 text-center">
				<DoorOpenIcon className="h-5 w-5" />
				<div class="flex w-full flex-col gap-1.5 text-left">
					<DialogTitle>{AppStore.doneModal.text ?? 'Done!'}</DialogTitle>
					<DialogDescription>{AppStore.doneModal.subText}</DialogDescription>
				</div>
				<Button onclick={handleClose}>
					{AppStore.doneModal.ctaText ?? 'Got it'}
				</Button>
			</div>
		</DialogHeader>
	</DialogContent>
</DialogModal>
