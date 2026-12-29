<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import CircleOff from '@lucide/svelte/icons/circle-off';
	import EllipsisVertical from '@lucide/svelte/icons/ellipsis-vertical';
	import Pause from '@lucide/svelte/icons/pause';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import * as DropdownMenu from '@cariva/ui/components/ui/dropdown-menu/index.js';
	let {
		name,
		patient,
		time = '',
		secondary = false,
		canMiss,
		onRecord
	}: {
		name: string;
		patient: string;
		time?: string;
		secondary?: boolean;
		canMiss: boolean;
		onRecord: (outcome: DoseOutcome) => void;
	} = $props();
	const when = $derived(time && `, ${time}`);
</script>

<div class="flex shrink-0 gap-2">
	<Button
		class="flex-1 sm:w-28"
		variant={secondary ? 'outline' : 'default'}
		aria-label={`Give ${name} to ${patient}${when}`}
		onclick={() => onRecord('given')}>Give</Button
	>
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}<Button
					{...props}
					variant="outline"
					size="icon"
					aria-label={`More choices for ${name} for ${patient}${when}`}
					><EllipsisVertical aria-hidden="true" /></Button
				>{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" class="w-44">
			<DropdownMenu.Item onSelect={() => onRecord('withheld')}
				><Pause aria-hidden="true" />Withhold</DropdownMenu.Item
			>
			<DropdownMenu.Item onSelect={() => onRecord('refused')}
				><Ban aria-hidden="true" />Refused</DropdownMenu.Item
			>
			{#if canMiss}<DropdownMenu.Item onSelect={() => onRecord('missed')}
					><CircleOff aria-hidden="true" />Missed</DropdownMenu.Item
				>{/if}
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>
