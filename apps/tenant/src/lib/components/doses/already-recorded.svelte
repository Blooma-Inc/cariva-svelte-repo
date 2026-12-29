<script lang="ts">
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Card } from '@cariva/ui/components/ui/card/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useDoseRecords } from '$lib/hooks/doses/use-doses';
	import { clockTime, dayLabel, doseDay, doseMoment, outcomeLabel } from '$lib/utils/doses';
	import { describeDose } from '$lib/utils/prescription-schedule';
	let {
		context,
		onChart,
		onBack
	}: { context: DoseContext; onChart: () => void; onBack: () => void } = $props();
	const query = useDoseRecords(
		() => context,
		() => ({ encounter: context.item.encounter_uid, prescription: context.item.prescription_uid })
	);
	const time = $derived(context.item.scheduled_for ?? '');
	const found = $derived(
		query.data?.find(
			(record) =>
				record.status === 'recorded' &&
				!!record.scheduled_for &&
				Date.parse(record.scheduled_for) === Date.parse(time)
		)
	);
</script>

<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
	<Card class="gap-3 border border-destructive p-4 sm:p-6" role="alert">
		<h3 class="text-base font-semibold">This dose was already recorded</h3>
		{#if query.isPending}<Skeleton class="h-5 w-56" />{/if}
		<p>
			{#if found}{found.performer_name} recorded it as {outcomeLabel(found.outcome).toLowerCase()} at
				{doseMoment(found.occurred_at, context.timezone)}.{/if}
			Your entry was not saved.
		</p>
		{#if found || query.isError}<dl class="space-y-2 border-t pt-3">
				{#if found?.dose_value && found.dose_unit && found.route}<div>
						<dt class="text-muted-foreground">Dose</dt>
						<dd>
							{describeDose({
								dose_value: found.dose_value,
								dose_unit: found.dose_unit,
								route: found.route
							})}
						</dd>
					</div>{/if}
				<div>
					<dt class="text-muted-foreground">Dose time</dt>
					<dd>
						{dayLabel(doseDay(time, context.timezone), context.timezone)}, {clockTime(
							time,
							context.timezone
						)}
					</dd>
				</div>
			</dl>{/if}
		{#if query.isError}<p>We could not load who recorded it. Check the medication chart.</p>{/if}
	</Card>
	{#if context.outcome === 'given'}<p>If you also gave this dose, tell the doctor now.</p>{/if}
</div>
<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
	<Button size="lg" variant="secondary" onclick={onChart}>View medication chart</Button>
	<Button size="lg" onclick={onBack}
		>{context.visit ? 'Back to prescriptions' : 'Back to round'}</Button
	>
</div>
