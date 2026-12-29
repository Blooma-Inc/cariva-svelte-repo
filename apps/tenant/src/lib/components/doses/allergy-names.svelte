<script lang="ts">
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useDoseAllergies } from '$lib/hooks/doses/use-doses';
	import { assessmentLabels } from '$lib/utils/allergies';
	let {
		scope,
		patientUid,
		revision = null,
		known,
		detailed = false
	}: {
		scope: DoseScope;
		patientUid: string;
		revision?: number | null;
		known?: DoseItem['allergy_summary'];
		detailed?: boolean;
	} = $props();
	type Risk = Pick<AllergyItem, 'substance'> &
		Partial<Pick<AllergyItem, 'reactions'>> & { criticality: string };
	const risks: Record<string, string> = {
		high: 'High risk',
		low: 'Low risk',
		'unable-to-assess': 'Risk not assessed'
	};
	const query = useDoseAllergies(
		() => scope,
		() => patientUid,
		() => revision,
		() => known?.active_risk_count !== 0 && (detailed || !known?.active_risks)
	);
	const summary = $derived(query.data?.summary ?? known);
	const items = $derived<Risk[]>(
		(detailed ? undefined : known?.active_risks) ?? query.data?.items ?? []
	);
	const states: Record<string, string> = {
		not_assessed: 'Allergies not assessed',
		no_known_allergies: 'No known allergies',
		unable_to_ascertain: 'Allergies not known'
	};
	const shown = $derived(detailed ? items : items.slice(0, 1));
</script>

{#if summary && !summary.active_risk_count}<Badge variant="outline"
		>{states[summary.assessment_state] ??
			assessmentLabels[summary.assessment_state as AllergySummary['assessment_state']] ??
			'Allergies not known'}</Badge
	>
{:else if items.length}<ul class="flex flex-wrap items-center gap-2" aria-label="Allergies">
		{#each shown as item, index (index)}<li class="flex flex-wrap items-center gap-2">
				<Badge variant="destructive" class="max-w-full whitespace-normal"
					><TriangleAlert aria-hidden="true" />Allergy: {item.substance}</Badge
				>{#if detailed}<span
						>{[
							...new Set(item.reactions?.flatMap((reaction) => reaction.manifestations)),
							risks[item.criticality]
						]
							.filter(Boolean)
							.join('. ')}.</span
					>{/if}
			</li>{/each}
		{#if (summary?.active_risk_count ?? 0) > shown.length}<li>
				<Badge variant="destructive">{(summary?.active_risk_count ?? 0) - shown.length} more</Badge>
			</li>{/if}
	</ul>
{:else if query.isError}<div class="flex flex-wrap items-center gap-2" role="alert">
		<Badge variant="destructive"
			><TriangleAlert aria-hidden="true" />{known
				? `${known.active_risk_count} ${known.active_risk_count === 1 ? 'allergy' : 'allergies'}`
				: 'Allergies'}, names not loaded</Badge
		><Button size="sm" variant="secondary" onclick={() => void query.refetch()}
			>Load allergies again</Button
		>
	</div>
{:else}<span role="status" aria-label="Loading allergies"><Skeleton class="h-5 w-40" /></span>{/if}
