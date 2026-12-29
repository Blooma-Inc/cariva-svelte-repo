<script lang="ts">
	import type { Snippet } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	let {
		isOpen,
		title,
		description,
		mutation,
		dirty,
		recheck = 'the admissions list',
		banner,
		onRetry,
		onClose,
		children
	}: {
		isOpen: boolean;
		title: string;
		description?: string;
		mutation: {
			readonly allowed: boolean;
			busy: boolean;
			pending: object | null;
			needsReload: boolean;
			error: string;
		};
		dirty: boolean;
		recheck?: string;
		banner?: Snippet;
		onRetry: () => void;
		onClose: () => void;
		children: Snippet<[() => void]>;
	} = $props();
	let closeRequested = $state(false);
	function close(force = false) {
		if (mutation.busy) return;
		if (!force && mutation.allowed && !mutation.needsReload && (dirty || mutation.pending)) {
			closeRequested = true;
			return;
		}
		onClose();
	}
</script>

<SheetModal {isOpen} closeModal={() => close()}>
	<SheetContent
		showCloseButton={false}
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
		onInteractOutside={(e) => {
			e.preventDefault();
			close();
		}}
		onEscapeKeydown={(e) => {
			e.preventDefault();
			close();
		}}
	>
		<Button
			variant="ghost"
			size="icon-sm"
			class="absolute top-2 right-2 bg-secondary"
			aria-label="Close"
			disabled={mutation.busy}
			onclick={() => close()}><X class="size-3" /></Button
		>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>{title}</SheetTitle>{#if description}<SheetDescription
					>{description}</SheetDescription
				>{/if}</SheetHeader
		>
		{@render banner?.()}
		{#if !mutation.allowed || mutation.needsReload}
			<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
				<EmptyState
					compact
					title={mutation.allowed ? 'These details changed' : 'Access changed'}
					description={mutation.allowed
						? `${mutation.error} Close this form and check the latest details.`
						: 'Your session or permissions changed. Close this form and open it again.'}
				/>
			</div>
			<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
				<Button size="lg" variant="secondary" onclick={() => close(true)}>Close</Button>
			</div>
		{:else}
			<div class="max-h-[40dvh] shrink-0 overflow-y-auto overscroll-contain empty:hidden">
				{#if closeRequested}<div class="m-4 space-y-3 rounded-xl border p-4 sm:mx-6">
						<p>
							{mutation.pending
								? `We could not confirm this was saved. If you close now, check ${recheck} before you try again.`
								: 'What you entered will be lost.'}
						</p>
						<div class="flex flex-wrap justify-end gap-2">
							<Button variant="secondary" onclick={() => (closeRequested = false)}
								>Keep working</Button
							><Button variant="destructive" onclick={() => close(true)}>Discard and close</Button>
						</div>
					</div>{/if}
				{#if mutation.pending && !mutation.busy}<div
						role="alert"
						class="m-4 space-y-3 rounded-xl border border-destructive p-4 sm:mx-6"
					>
						<p class="font-semibold">We could not confirm this was saved</p>
						<p>Your entry is kept. Try again to check. It will not be saved twice.</p>
						<Button onclick={onRetry}>Try again</Button>
					</div>{/if}
			</div>
			{@render children(() => close())}
		{/if}
	</SheetContent>
</SheetModal>
