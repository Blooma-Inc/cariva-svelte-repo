<script lang="ts">
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	let { report, timezone }: { report: InvestigationReportItem; timezone: string } = $props();
</script>

<Card class="gap-3 p-4">
	<div class="flex flex-wrap gap-2">
		<h4 class="font-semibold">Version {report.version}</h4>
		<Badge variant={report.status === 'entered-in-error' ? 'destructive' : 'secondary'}
			>{report.status}</Badge
		>{#if report.is_current}<Badge variant="secondary">Current</Badge
			>{:else if report.is_released}<Badge variant="secondary">Historical version</Badge
			>{/if}{#if report.reported_critical}<Badge variant="destructive">Reported critical</Badge
			>{/if}
	</div>
	<p class="text-xs text-muted-foreground">
		Performed by {report.performer.actor_name} · {encounterDate(
			report.content.performed_at,
			timezone
		)} · {report.content.performing_laboratory}
	</p>
	<p class="text-xs text-muted-foreground">
		Recorded by {report.recorded_by.actor_name} · {encounterDate(report.recorded_by.at, timezone)}
	</p>
	{#if report.released_by}<p class="text-xs text-muted-foreground">
			Released by {report.released_by.actor_name} · {encounterDate(report.released_by.at, timezone)}
		</p>{/if}
	{#each report.components as component (component.definition.code)}<div
			class="space-y-1 border-t pt-3 text-sm"
		>
			<h5 class="font-medium">{component.definition.display}</h5>
			{#if component.result}{@const result = component.result}
				<p class="break-words whitespace-pre-wrap">
					{#if result.data_absent_reason}No measured value: {result.data_absent_reason}{:else if result.quantity}{result
							.quantity.comparator ?? ''}
						{result.quantity.value}
						{result.quantity.unit
							.display}{:else if result.coded_value}{component.definition.choices?.find(
							(item) => item.code === result.coded_value
						)?.display ?? result.coded_value}{:else}{result.text_value}{/if}
				</p>
				<p>
					Reported interpretation: {result.interpretation?.replaceAll('_', ' ') ?? 'Not assessed'}
				</p>
				{#if result.reference_interval.state === 'provided'}<p>
						Supplied reference: {result.reference_interval.low ?? ''}{result.reference_interval
							.low != null || result.reference_interval.high != null
							? ' – '
							: ''}{result.reference_interval.high ?? ''}
						{result.reference_interval.unit?.display ?? ''}
						{result.reference_interval.text ?? ''}
					</p>
					{#if result.reference_interval.applicability}<p>
							Applicability: {result.reference_interval.applicability}
						</p>{/if}{#if result.reference_interval.method}<p>
							Method: {result.reference_interval.method}
						</p>{/if}{:else}<p class="text-muted-foreground">Reference interval unavailable</p>{/if}
			{:else}<p class="text-muted-foreground">No value recorded</p>{/if}
		</div>{/each}
	<p class="text-sm">
		Overall reported interpretation: {report.content.interpretation?.replaceAll('_', ' ') ??
			'Not assessed'}
	</p>
	{#if report.content.conclusion}<p class="text-sm break-words whitespace-pre-wrap">
			{report.content.conclusion}
		</p>{/if}
	{#if report.correction_reason}<p class="text-sm whitespace-pre-wrap">
			Correction reason: {report.correction_reason}
		</p>{/if}
	{#if report.withdrawal}<p class="text-sm whitespace-pre-wrap">
			Withdrawal: {report.withdrawal.reason} · {report.withdrawal.actor_name} · {encounterDate(
				report.withdrawal.at,
				timezone
			)}
		</p>{/if}
	{#if report.supersedes_report_uid}<p class="text-xs break-all text-muted-foreground">
			Corrects report: {report.supersedes_report_uid}
		</p>{/if}
	{#if report.superseded_by_report_uid}<p class="text-xs break-all text-muted-foreground">
			Replaced by report: {report.superseded_by_report_uid}
		</p>{/if}
	{#if report.reviews?.length}<div class="space-y-2 border-t pt-3">
			<h5 class="text-sm font-medium">Reviews of this version</h5>
			{#each report.reviews as review (review.uid)}<p class="text-sm whitespace-pre-wrap">
					{review.reviewer.actor_name} · {encounterDate(
						review.reviewer.at,
						timezone
					)}{review.follow_up_note ? ` · ${review.follow_up_note}` : ''}
				</p>{/each}
		</div>{/if}
	<p class="text-xs text-muted-foreground">
		Review does not confirm treatment, patient contact or critical-result escalation.
	</p>
</Card>
