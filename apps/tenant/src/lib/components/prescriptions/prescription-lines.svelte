<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { describePrescription } from '$lib/utils/prescription-schedule';
	let {
		entries,
		problems,
		timezone,
		disabled,
		onEdit,
		onRemove
	}: {
		entries: PrescriptionEntry[];
		problems: Record<string, string>;
		timezone: string;
		disabled: boolean;
		onEdit: (id: string) => void;
		onRemove: (id: string) => void;
	} = $props();
</script>

<ol class="space-y-3" aria-label="Medications to save">
	{#each entries as entry (entry.id)}<li>
			<Card class={['gap-3 p-4 text-sm', problems[entry.id] && 'border-destructive']}>
				<h4 class="font-medium break-words">{entry.name}</h4>
				{#if problems[entry.id]}<p role="alert" class="text-destructive">
						{problems[entry.id]}
					</p>{/if}
				<p class="break-words">{describePrescription(entry.line, timezone)}</p>
				{#if entry.line.give_on_site}<p class="font-medium">To be given during this visit</p>{/if}
				<p class="break-words whitespace-pre-wrap">
					Patient instructions: {entry.line.patient_instructions}
				</p>
				{#if entry.line.notes}<p class="break-words whitespace-pre-wrap">
						Additional notes: {entry.line.notes}
					</p>{/if}
				<div class="flex flex-wrap gap-2">
					<Button
						type="button"
						variant="secondary"
						size="sm"
						{disabled}
						aria-label={`Edit ${entry.name}`}
						onclick={() => onEdit(entry.id)}>Edit</Button
					><Button
						type="button"
						variant="destructive"
						size="sm"
						{disabled}
						aria-label={`Remove ${entry.name}`}
						onclick={() => onRemove(entry.id)}>Remove</Button
					>
				</div>
			</Card>
		</li>{/each}
</ol>
