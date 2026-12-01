<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import ClipboardList from '@lucide/svelte/icons/clipboard-list';
	import { AppModals } from '$lib/store/app/modal-types';
	import RecentRegistration from './components/recent-registration.svelte';
	import { stores } from '$lib/store/index.svelte';

	import { canReadCorrections } from '$lib/utils/identity-corrections';
	import { patientSession, canQuickRegister } from '$lib/utils/patient-registration';

	const canRegister = $derived(canQuickRegister(stores));
</script>

<div class="flex w-full min-w-0 flex-col gap-4">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<Heading>Patients</Heading>
			<Paragraph size="sm" muted>Find registered patients or quickly register a walk-in.</Paragraph>
		</div>
		<div class="flex flex-wrap gap-2">
			{#if canReadCorrections(stores)}<Button
					variant="secondary"
					href={resolve('/(protected)/patients/requests')}
					><ClipboardList class="size-3" aria-hidden="true" />Requests</Button
				>{/if}{#if canRegister}
				<Button
					onclick={() => {
						if (canQuickRegister(stores))
							stores.AppStore.toggleModals({
								name: AppModals.QUICK_REGISTRATION_MODAL,
								open: true,
								session: patientSession(stores)
							});
					}}><UserPlus class="size-3" aria-hidden="true" />Quick registration</Button
				>
				<Button variant="secondary" href={resolve('/(protected)/patients/register')}
					><ClipboardList class="size-3" aria-hidden="true" />Full registration</Button
				>
			{/if}
		</div>
	</div>
	<RecentRegistration />
</div>
