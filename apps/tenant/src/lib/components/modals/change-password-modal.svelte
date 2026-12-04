<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { useQueryClient } from '@tanstack/svelte-query';
	import X from '@lucide/svelte/icons/x';
	import DialogModal from '$lib/atoms/parent-modals/dialogModal.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { user } from '$lib/hooks/user/fetch-key-factory';
	import { ChangePasswordSchema } from '$routes/auth/validator';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import {
		DialogContent,
		DialogHeader,
		DialogTitle,
		DialogDescription
	} from '@cariva/ui/components/ui/dialog/index.js';

	const { AppStore, AuthStore } = stores;
	const client = useQueryClient();
	const session = untrack(() => AuthStore.sessionKey);
	const allowed = $derived(!!session && session === AuthStore.sessionKey);
	const busy = $derived(AuthStore.loaders.isChangingPassword);
	AuthStore.errors.isChangingPassword = '';
	function close() {
		if (busy) return;
		AppStore.toggleModals({ name: AppModals.CHANGE_PASSWORD_MODAL, open: false });
	}
	const form = superForm(
		{ old_password: '', new_password: '', confirm_password: '' },
		{
			SPA: true,
			dataType: 'json',
			resetForm: false,
			validators: zod4Client(ChangePasswordSchema),
			onUpdated: async ({ form: updated }) => {
				if (!updated.valid || busy || !allowed) return;
				const success = await AuthStore.changePassword(updated.data);
				if (!success || !allowed) return;
				clearFields();
				close();
				void client.invalidateQueries({ queryKey: user.getUserProfile(session).keys() });
			}
		}
	);
	const { form: data, enhance } = form;
	function clearFields() {
		$data = { old_password: '', new_password: '', confirm_password: '' };
	}
	onDestroy(() => {
		clearFields();
		if (session === AuthStore.sessionKey) AuthStore.errors.isChangingPassword = '';
	});
	$effect(() => {
		if (!allowed) clearFields();
	});
</script>

<DialogModal isOpen={AppStore.isOpen.CHANGE_PASSWORD_MODAL} closeModal={close}>
	<DialogContent
		showCloseButton={false}
		class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0"
		onInteractOutside={(event) => event.preventDefault()}
		onEscapeKeydown={(event) => {
			if (busy) event.preventDefault();
		}}
	>
		<Button
			variant="ghost"
			size="icon-sm"
			class="absolute top-2 right-2 bg-secondary"
			aria-label="Close change password"
			disabled={busy}
			onclick={close}><X class="size-3" /></Button
		>
		<DialogHeader class="shrink-0 border-b p-2 pr-12">
			<DialogTitle>Change password</DialogTitle>
			<DialogDescription>Enter your current password and choose a new one.</DialogDescription>
		</DialogHeader>
		<form use:enhance class="flex min-h-0 flex-col overflow-hidden">
			<div class="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
				{#if !allowed}<p role="alert">Your session changed. Sign in again to continue.</p>{/if}
				{#if AuthStore.errors.isChangingPassword}<p role="alert" class="text-sm text-destructive">
						{AuthStore.errors.isChangingPassword}
					</p>{/if}
				<fieldset disabled={busy || !allowed} class="flex min-w-0 flex-col gap-4">
					<FormField {form} name="old_password">
						<InputField
							label="Current password"
							type="password"
							autocomplete="current-password"
							bind:value={$data.old_password}
							required
						/>
					</FormField>
					<FormField {form} name="new_password">
						<InputField
							label="New password"
							type="password"
							autocomplete="new-password"
							bind:value={$data.new_password}
							required
						/>
					</FormField>
					<FormField {form} name="confirm_password">
						<InputField
							label="Confirm new password"
							type="password"
							autocomplete="new-password"
							bind:value={$data.confirm_password}
							required
						/>
					</FormField>
				</fieldset>
			</div>
			<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
				<Button type="button" variant="secondary" disabled={busy} onclick={close}>Cancel</Button>
				<Button type="submit" disabled={busy || !allowed} isLoading={busy}>Change password</Button>
			</div>
		</form>
	</DialogContent>
</DialogModal>
