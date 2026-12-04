<script lang="ts">
	import { untrack } from 'svelte';
	import { CalendarDate, parseDate } from '@internationalized/date';
	import { DateField } from '@cariva/ui/components/date-fields/index.js';
	import { FormControl } from '@cariva/ui/components/ui/form/index.js';
	let {
		value = $bindable(''),
		label,
		disabled = false
	}: { value: string; label: string; disabled?: boolean } = $props();
	function parse(value: string) {
		try {
			return value ? parseDate(value) : undefined;
		} catch {
			return undefined;
		}
	}
	let current = $state<CalendarDate | undefined>(untrack(() => parse(value)));
	let previous = untrack(() => value);
	function commit(next: CalendarDate | undefined) {
		current = next;
		previous = next?.toString() ?? '';
		value = previous;
	}
	$effect(() => {
		if (value !== previous) {
			previous = value;
			current = parse(value);
		}
	});
</script>

<FormControl
	>{#snippet children({ props })}<DateField
			{...props}
			{label}
			{disabled}
			value={current}
			onValueChange={commit}
			onEditStateChange={({ incomplete }) => {
				if (incomplete) {
					previous = '';
					value = '';
				}
			}}
		/>{/snippet}</FormControl
>
