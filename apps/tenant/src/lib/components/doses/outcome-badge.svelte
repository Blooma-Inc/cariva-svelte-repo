<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import Check from '@lucide/svelte/icons/check';
	import CircleOff from '@lucide/svelte/icons/circle-off';
	import Pause from '@lucide/svelte/icons/pause';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { outcomeLabel } from '$lib/utils/doses';
	let { outcome }: { outcome: string } = $props();
	const icons: Record<string, typeof Ban> = {
		given: Check,
		withheld: Pause,
		refused: Ban,
		missed: CircleOff
	};
	const Icon = $derived(icons[outcome]);
</script>

<Badge variant={outcome === 'given' ? 'default' : 'secondary'}
	>{#if Icon}<Icon aria-hidden="true" />{/if}{outcomeLabel(outcome)}</Badge
>
