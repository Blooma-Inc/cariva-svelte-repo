<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { vitalFields } from '$lib/validators/vitals';
	let { item, timezone, context }: { item: VitalsItem; timezone: string; context?: Snippet } =
		$props();
</script>

<Card class="gap-4 p-4">
	<div class="space-y-1">
		{#if context}{@render context()}{/if}
		<h3 class="text-sm font-semibold">{encounterDate(item.measured_at, timezone)}</h3>
		<p class="text-xs text-muted-foreground">
			Recorded by {item.recorder?.display_name ?? 'Staff details unavailable'}
		</p>
		<p class="text-xs text-muted-foreground">
			Saved {encounterDate(item.created_at, timezone)}
		</p>
	</div>
	<dl class="grid grid-cols-2 gap-4">
		{#each vitalFields as field (field.key)}
			<div>
				<dt class="text-xs text-muted-foreground">{field.label}</dt>
				<dd class="mt-1 text-sm font-medium">
					{item.measurements[field.key] === undefined
						? 'Not recorded'
						: `${item.measurements[field.key]} ${field.unit}`}
				</dd>
			</div>
		{/each}
	</dl>
</Card>
