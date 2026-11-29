<script lang="ts">
	import { Heading } from '@cariva/ui/components/ui/typography/index.js';
	let {
		title,
		plain = false,
		items
	}: {
		title: string;
		plain?: boolean;
		items: Array<{ label: string; value: string | null | undefined }>;
	} = $props();
</script>

<section class={plain ? 'space-y-4' : 'rounded-xl bg-muted/40 p-4'}>
	<Heading level="h3" class={plain ? 'border-b pb-3 text-base!' : 'mb-4 text-base!'}
		>{title}</Heading
	>
	<dl class={plain ? 'grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2' : 'grid gap-3 text-sm'}>
		{#each items as item (item.label)}
			<div class={plain ? 'min-w-0 space-y-1' : 'grid grid-cols-[.9fr_1.1fr] gap-3'}>
				<dt class="text-muted-foreground">{item.label}</dt>
				<dd class="min-w-0 font-medium wrap-break-word">{item.value || 'Not recorded'}</dd>
			</div>
		{/each}
	</dl>
</section>
