<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	let {
		title,
		detail,
		onOpen
	}: {
		title: string;
		detail: string;
		onOpen?: () => void;
	} = $props();
</script>

<div role="alert" class="space-y-3 rounded-xl border border-destructive p-4">
	<p class="font-semibold">{title}</p>
	<p>{detail}</p>
	<p class="text-muted-foreground">
		You can see only your own drafts. If you have none here, ask your colleagues to finish theirs.
	</p>
	{#if onOpen}<Button type="button" variant="outline" onclick={onOpen}>Open notes</Button>{/if}
</div>
