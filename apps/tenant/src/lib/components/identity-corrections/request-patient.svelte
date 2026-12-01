<script lang="ts">
	import { resolve } from '$app/paths';
	import type { TenantCorrectionSummary } from '$lib/utils/tenant-correction-requests';
	let { patient }: { patient: TenantCorrectionSummary['patient'] } = $props();
</script>

<a
	class="font-medium text-primary hover:underline"
	href={resolve('/(protected)/patients/[id]', { id: patient.uid })}>{patient.display_name}</a
>
<div class="text-xs text-muted-foreground">{patient.patient_no}</div>
