<script lang="ts" module>
	export type PatientMetric = {
		label: string;
		value?: string;
		detail?: string;
		state?: 'pending' | 'error';
		onRetry?: () => void;
		onOpen?: () => void;
	};
</script>

<script lang="ts">
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	let {
		metrics,
		scope,
		onEncounters
	}: { metrics: PatientMetric[]; scope?: string; onEncounters?: () => void } = $props();
</script>

<Card class="gap-0 py-0">
	<dl class="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
		{#each metrics as metric (metric.label)}<div class="min-w-0 space-y-1">
				<dt class="text-sm text-muted-foreground">{metric.label}</dt>
				<dd class="text-sm font-semibold break-words">
					{#if metric.state === 'pending'}<Skeleton
							class="h-5 w-32"
							aria-label={`Loading ${metric.label.toLowerCase()}`}
						/>{:else if metric.state === 'error'}<span class="font-normal text-muted-foreground"
							>Couldn’t load</span
						>{#if metric.onRetry}<Button
								variant="secondary"
								size="sm"
								class="ml-2"
								onclick={metric.onRetry}>Retry {metric.label.toLowerCase()}</Button
							>{/if}{:else if metric.onOpen}<Button
							variant="link"
							class="h-auto p-0 text-left whitespace-normal"
							onclick={metric.onOpen}>{metric.value ?? 'Unavailable'}</Button
						>{:else}{metric.value ?? 'Unavailable'}{/if}
				</dd>
				{#if metric.detail}<p class="text-xs text-muted-foreground">{metric.detail}</p>{/if}
			</div>{/each}
	</dl>
	{#if scope}<p class="px-5 pb-4 text-xs text-muted-foreground sm:px-6">{scope}</p>{/if}
	{#if onEncounters}<Button
			class="w-full justify-start rounded-none border-0 px-5 text-xs sm:px-6"
			onclick={onEncounters}>View encounter history<ArrowRight class="size-3" /></Button
		>{/if}
</Card>
