<script lang="ts">
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { allergyLabel } from '$lib/utils/allergies';
	import { patientDate } from '$lib/utils/patient-profile';
	let { item }: { item: AllergyHistoryContent } = $props();
</script>

<div class="space-y-3 text-sm">
	<p class="font-semibold break-words">{item.substance}</p>
	<div class="flex flex-wrap gap-2">
		<Badge variant="secondary">{allergyLabel(item.category)}</Badge>
		<Badge variant="secondary">{allergyLabel(item.verification_status)}</Badge>
		{#if item.verification_status !== 'entered-in-error'}<Badge variant="secondary"
				>{allergyLabel(item.clinical_status)}</Badge
			>{/if}
		<Badge variant={item.criticality === 'high' ? 'destructive' : 'secondary'}
			>Potential harm: {allergyLabel(item.criticality)}</Badge
		>
	</div>
	<p class="text-muted-foreground">
		Mechanism: {item.mechanism ? allergyLabel(item.mechanism) : 'Unknown'}
	</p>
	{#if item.onset_date || item.onset_text}<p>
			Onset: {item.onset_date ? patientDate(item.onset_date) : item.onset_text}
		</p>{/if}
	{#if item.last_occurrence}<p>Last occurrence: {patientDate(item.last_occurrence)}</p>{/if}
	{#if item.information_source}<p class="break-words">
			Information source: {item.information_source}
		</p>{/if}
	{#if item.notes}<p class="break-words whitespace-pre-wrap">{item.notes}</p>{/if}
	{#if item.reactions?.length}<ul class="space-y-2" aria-label="Reported reactions">
			{#each item.reactions as reaction, i (reaction.uid ?? i)}<li
					class="space-y-1 rounded-lg border p-3"
				>
					<p class="break-words">{reaction.manifestations.join(', ')}</p>
					<p class="text-xs text-muted-foreground">
						Reaction severity: {reaction.severity
							? allergyLabel(reaction.severity)
							: 'Not recorded'}{reaction.occurred_on
							? ` · ${patientDate(reaction.occurred_on)}`
							: ''}
					</p>
					{#if reaction.description}<p class="break-words whitespace-pre-wrap">
							{reaction.description}
						</p>{/if}
				</li>{/each}
		</ul>{:else}<p class="text-xs text-muted-foreground">Reaction details not recorded.</p>{/if}
</div>
