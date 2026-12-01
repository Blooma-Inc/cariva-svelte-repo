<script lang="ts">
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import {
		correctionStatusLabels,
		correctionStatusVariants
	} from '$lib/utils/identity-corrections';
	let { status }: { status: IdentityCorrection['status'] } = $props();
</script>

<Badge variant={correctionStatusVariants[status]}>{correctionStatusLabels[status]}</Badge>
