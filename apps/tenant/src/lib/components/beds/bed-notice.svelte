<script lang="ts">
	let { title, detail }: { title: string; detail: string } = $props();
</script>

<div role="alert" class="space-y-1 rounded-xl border border-destructive p-4">
	<p class="font-semibold">{title}</p>
	<p class="break-words">{detail}</p>
</div>
