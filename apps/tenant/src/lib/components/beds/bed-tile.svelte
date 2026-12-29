<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { bedName, bedState, bedStates, type BedState } from '$lib/utils/beds';
	import BedStateLabel from './bed-state.svelte';
	let { bed, wardActive, onOpen }: { bed: BedItem; wardActive: boolean; onOpen?: () => void } =
		$props();
	const state = $derived(bedState(bed, wardActive));
	const note = $derived([bed.room_label, bed.status_note].filter(Boolean).join(' · '));
	const actions: Partial<Record<BedState, string>> = {
		occupied: 'See patient',
		cleaning: 'Mark as ready'
	};
	const shape = 'min-h-14 w-full flex-col items-start justify-center gap-1 px-3 py-2';
</script>

{#snippet content()}
	<span class="max-w-full truncate text-sm font-semibold">{bedName(bed.label)}</span>
	<span class="text-xs"><BedStateLabel {state} /></span>
{/snippet}

{#if onOpen}<Button
		variant="outline"
		class={`h-auto text-foreground ${shape}`}
		title={note || undefined}
		aria-label={`${bedName(bed.label)}: ${bedStates[state].label}. ${actions[state] ?? 'Assign patient'}`}
		onclick={onOpen}>{@render content()}</Button
	>
{:else}<div class={`flex rounded-xl border ${shape}`} title={note || undefined}>
		{@render content()}
	</div>{/if}
