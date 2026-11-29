<script lang="ts">
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { encounterStatuses } from '$lib/utils/encounter-workspace';
	let { status }: { status: EncounterStatus } = $props();
</script>

<Badge variant="secondary">{encounterStatuses[status] ?? status}</Badge>
