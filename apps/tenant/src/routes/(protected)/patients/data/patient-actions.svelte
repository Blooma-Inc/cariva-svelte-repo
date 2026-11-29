<script lang="ts" module>
	export interface PatientActionsProps {
		linkedTenantPatient: LinkedTenantPatientItem;
	}
</script>

<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import * as DropdownMenu from '@cariva/ui/components/ui/dropdown-menu/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { PERMISSIONS } from '$lib/configs/permissions';

	let { linkedTenantPatient }: PatientActionsProps = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="secondary" size="icon">
				<EllipsisVerticalIcon class="size-3" />
				<span class="sr-only">Open patient actions</span>
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>

	<DropdownMenu.Content align="end" class="w-fit">
		{#if stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ)}<DropdownMenu.Item
				onSelect={() => {
					void goto(resolve('/(protected)/patients/[id]', { id: linkedTenantPatient.patient_uid }));
				}}
			>
				<EyeIcon class="size-3" />
				View Details
			</DropdownMenu.Item>{/if}
	</DropdownMenu.Content>
</DropdownMenu.Root>
