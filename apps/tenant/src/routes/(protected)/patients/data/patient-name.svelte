<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import * as Avatar from '@cariva/ui/components/ui/avatar/index.js';
	import { getInitials } from '$lib/utils/strings';
	import { patientName } from '$lib/utils/patient-profile';
	let { patient }: { patient: LinkedTenantPatientItem } = $props();
	const name = $derived(patientName(patient.patient));
</script>

<Button
	variant="link"
	class="h-auto justify-start gap-2 p-0 text-left whitespace-normal"
	href={resolve('/(protected)/patients/[id]', { id: patient.patient_uid })}
>
	<Avatar.Root class="size-8 shrink-0"
		><Avatar.Fallback>{getInitials(name)}</Avatar.Fallback></Avatar.Root
	><span class="font-medium">{name}</span>
</Button>
