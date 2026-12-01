<script lang="ts">
	import DialogModal from '$lib/atoms/parent-modals/dialogModal.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import {
		DialogContent,
		DialogTitle,
		DialogDescription,
		DialogHeader
	} from '@cariva/ui/components/ui/dialog/index.js';

	import CircleCheckBigIcon from '@lucide/svelte/icons/circle-check-big';

	const { AppStore } = stores;
</script>

<DialogModal isOpen={AppStore.isOpen.DYNAMIC} closeModal={AppStore.dynamicModal.btnFn}>
	<DialogContent showCloseButton={false}>
		<div class="mx-auto flex w-full flex-col space-y-6 p-4">
			<div class="flex flex-col items-center justify-center space-y-4">
				<div class="flex w-full items-center justify-center">
					<CircleCheckBigIcon size={60} class="text-green-800" />
				</div>
				<DialogHeader class="w-full">
					<DialogTitle>{AppStore.dynamicModal.title}</DialogTitle>
					{#if AppStore.dynamicModal.description}
						<DialogDescription>
							{AppStore.dynamicModal.description}
						</DialogDescription>
					{/if}</DialogHeader
				>
			</div>

			<Button class="w-full" size="lg" onclick={() => AppStore.dynamicModal.btnFn()}>
				{AppStore.dynamicModal.btnText}
			</Button>
		</div>
	</DialogContent>
</DialogModal>
