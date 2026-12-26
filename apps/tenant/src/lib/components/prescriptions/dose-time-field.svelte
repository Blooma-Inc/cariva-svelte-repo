<script lang="ts">
	import { untrack } from 'svelte';
	import { parseTime, type Time } from '@internationalized/date';
	import { TimeField } from '@cariva/ui/components/date-fields/index.js';
	let {
		value = $bindable(''),
		label,
		disabled = false,
		error
	}: { value: string; label: string; disabled?: boolean; error?: string } = $props();
	const read = (time: string) => (time ? parseTime(time) : undefined);
	let current = $state.raw<Time | undefined>(untrack(() => read(value)));
	let previous = untrack(() => value);
	function commit(next: Time | undefined) {
		current = next;
		previous = next?.toString().slice(0, 5) ?? '';
		value = previous;
	}
	$effect(() => {
		if (value !== previous) {
			previous = value;
			current = read(value);
		}
	});
</script>

<TimeField
	{label}
	{disabled}
	{error}
	value={current}
	onValueChange={commit}
	onEditStateChange={({ incomplete }) => {
		if (incomplete) previous = value = '';
	}}
	showClear={false}
	internal
	required
/>
