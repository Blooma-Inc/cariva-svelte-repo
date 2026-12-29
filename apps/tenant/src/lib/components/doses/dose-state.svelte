<script lang="ts">
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Clock from '@lucide/svelte/icons/clock';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { doseStates } from '$lib/utils/round';
	import { snakeCaseToSentenceCase } from '$lib/utils/strings';
	import OutcomeBadge from './outcome-badge.svelte';
	let { item }: { item: Pick<DoseItem, 'record' | 'state'> } = $props();
	const looks = {
		overdue: { icon: CircleAlert, variant: 'destructive' },
		due: { icon: Clock, variant: 'warning' },
		upcoming: { icon: CalendarClock, variant: 'secondary' }
	} as const;
	const look = $derived(looks[item.state as keyof typeof looks]);
</script>

{#if item.record}<OutcomeBadge outcome={item.record.outcome} />
{:else if item.state}<Badge variant={look?.variant ?? 'secondary'}
		>{#if look}<look.icon aria-hidden="true" />{/if}{doseStates[item.state] ??
			snakeCaseToSentenceCase(item.state)}</Badge
	>{/if}
