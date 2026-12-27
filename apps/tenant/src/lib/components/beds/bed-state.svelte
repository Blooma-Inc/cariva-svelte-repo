<script lang="ts">
	import { bedStates, type BedState } from '$lib/utils/beds';
	let { state }: { state: BedState } = $props();
</script>

<span class="flex items-center gap-1.5 font-medium"
	><span class="size-2 shrink-0 rounded-full {bedStates[state].color}" aria-hidden="true"
	></span>{bedStates[state].label}</span
>
