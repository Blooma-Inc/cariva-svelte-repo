<script lang="ts">
	import type { Component } from 'svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { stores } from '$lib/store/index.svelte';

	const ModalsMap = {
		[AppModals.CHANGE_PASSWORD_MODAL]: () =>
			import('$lib/components/modals/change-password-modal.svelte'),
		[AppModals.IDENTITY_CORRECTION_MODAL]: () =>
			import('$lib/components/identity-corrections/review-modal.svelte'),
		[AppModals.TENANT_LIFECYCLE_MODAL]: () =>
			import('$routes/(protected)/tenants/modals/tenant-lifecycle-modal.svelte'),
		[AppModals.DONE]: () => import('$lib/components/modals/done-modal.svelte'),
		[AppModals.DYNAMIC]: () => import('$lib/components/modals/dynamic-modal.svelte'),
		[AppModals.ACCOUNT_LOCKED_MODAL]: () =>
			import('$lib/components/modals/account-locked-modal.svelte'),
		[AppModals.DEACTIVATED_ACCOUNT_MODAL]: () =>
			import('$lib/components/modals/deactivated-account-modal.svelte'),
		[AppModals.SETUP_TFA_MODAL]: () => import('$lib/components/modals/setup-tfa-modal.svelte'),
		[AppModals.ENABLE_TFA_MODAL]: () => import('$lib/components/modals/enable-tfa-modal.svelte'),
		[AppModals.TFA_BACKUP_CODES]: () =>
			import('$lib/components/modals/tfa-backup-codes-modal.svelte'),
		[AppModals.TFA_VERIFICATION_MODAL]: () =>
			import('$lib/components/modals/tfa-verification-modal.svelte'),
		[AppModals.REQUEST_EMAIL_VERIFICATION_MODAL]: () =>
			import('$lib/components/modals/request-email-verification-modal.svelte'),
		[AppModals.FORGOT_PWD_MODAL]: () => import('$lib/components/modals/forgot-pwd-modal.svelte'),
		[AppModals.SESSION_TIMEOUT_MODAL]: () =>
			import('$lib/components/modals/session-timeout-modal.svelte'),
		[AppModals.LOGOUT_MODAL]: () => import('$lib/components/modals/logout-modal.svelte'),
		[AppModals.PLANS_FORM_MODAL]: () =>
			import('$routes/(protected)/system-settings/components/subscriptions/modals/plans-form-modal.svelte'),
		[AppModals.TENANT_FORM_MODAL]: () =>
			import('$routes/(protected)/tenants/modals/tenant-form-modal.svelte'),
		[AppModals.ACTIVATE_TENANT_MODAL]: () =>
			import('$routes/(protected)/tenants/modals/activate-tenant-modal.svelte'),
		[AppModals.PROFILE_FORM_MODAL]: () =>
			import('$routes/(protected)/profile/modals/profile-form-modal.svelte')
	};

	let { AppStore } = stores;

	const openModalsComponent = $derived.by(() => {
		return Object.entries(ModalsMap).reduce(
			(
				acc: { Render: () => Promise<{ default: Component }>; name: string }[],
				[keyName, modal]
			) => {
				if (AppStore.isOpen[keyName as keyof typeof AppModals]) {
					acc.push({ Render: modal, name: keyName });
				}
				return acc;
			},
			[]
		);
	});
</script>

{#each openModalsComponent as { Render, name }, index (name)}
	{#await Render() then { default: Modal }}
		<Modal key="{name}_{index}" />
	{/await}
{/each}
