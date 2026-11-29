<script lang="ts">
	import { today, type CalendarDate } from '@internationalized/date';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import { cn } from '@cariva/ui/utils';
	import {
		appointmentMonth,
		appointmentsOnCalendarDays,
		appointmentCalendarTime,
		appointmentCalendarTone
	} from '$lib/utils/appointment-calendar';
	import { appointmentStatuses } from '$lib/utils/appointment-workspace';
	import CalendarLegend from './appointment-calendar-legend.svelte';
	import BookAppointment from './book-appointment.svelte';
	let {
		date,
		timezone,
		records,
		loading,
		error,
		filtered,
		onretry,
		onView,
		onDay,
		onClear
	}: {
		date: CalendarDate;
		timezone: string;
		records: AppointmentListItem[];
		loading: boolean;
		error: string;
		filtered: boolean;
		onretry: () => void;
		onView: (uid: string) => void;
		onDay: (date: CalendarDate) => void;
		onClear: () => void;
	} = $props();
	const month = $derived(appointmentMonth(date, timezone));
	const days = $derived(appointmentsOnCalendarDays(records, month.days, timezone));
	const dateLabel = $derived(
		new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'full' })
	);
	const weekday = $derived(
		new Intl.DateTimeFormat('en-GB', { timeZone: timezone, weekday: 'short' })
	);
	function eventLabel(record: AppointmentListItem) {
		return `${record.patient?.display_name ?? 'Patient unavailable'}. ${dateLabel.format(new Date(record.starts_at))}, ${appointmentCalendarTime(record.starts_at, timezone, true)}. ${record.practitioner?.display_name ?? 'Practitioner unavailable'}. ${record.service?.name ?? 'Service unavailable'}. ${appointmentStatuses[record.status]}.`;
	}
</script>

<div
	class="flex min-w-0 flex-col gap-3"
	aria-label="Monthly appointment calendar"
	aria-busy={loading}
>
	{#if !loading && error}<EmptyState
			bordered
			kind="error"
			title="Couldn’t load this month’s appointments"
			description={error}
			onAction={onretry}
		/>
	{:else}
		{#if !loading && !records.length}<EmptyState
				bordered
				compact
				kind={filtered ? 'no-results' : 'empty'}
				title={filtered ? 'No matching appointments' : 'No appointments scheduled'}
				description={filtered
					? 'Try another search or clear your filters.'
					: 'There are no appointments across the displayed dates. Select a date or book a patient visit.'}
				icon={filtered ? undefined : CalendarClock}
				>{#snippet actions()}{#if filtered}<Button
							type="button"
							variant="secondary"
							onclick={onClear}>Clear filters</Button
						>{:else}<BookAppointment date={date?.toString()} />{/if}{/snippet}</EmptyState
			>{/if}
		<div
			class="max-h-[75vh] overflow-auto overscroll-contain rounded-xl border bg-card text-card-foreground"
			role="region"
			aria-label="Scrollable month calendar"
		>
			<div class="min-w-[840px]">
				<div class="sticky top-0 z-10 grid grid-cols-7 border-b bg-card">
					{#each month.days.slice(0, 7) as day (day.toString())}<div
							class="border-r px-3 py-2 text-xs font-medium text-muted-foreground last:border-r-0"
						>
							{weekday.format(day.toDate(timezone))}
						</div>{/each}
				</div>
				<div class="grid grid-cols-7">
					{#each days as day, index (day.date.toString())}<div
							class={cn(
								'flex min-h-[160px] min-w-0 flex-col gap-1 border-r border-b p-2',
								index % 7 === 6 && 'border-r-0',
								index >= days.length - 7 && 'border-b-0',
								day.date.month !== month.start.month && 'bg-muted/30'
							)}
							role="group"
							aria-label={`Appointments for ${dateLabel.format(day.date.toDate(timezone))}`}
						>
							<div class="flex items-center justify-between gap-1">
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									class={cn(
										'shrink-0 rounded-full',
										day.date.month !== month.start.month && 'text-muted-foreground',
										day.date.compare(today(timezone)) === 0 &&
											'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
									)}
									aria-label={`View ${dateLabel.format(day.date.toDate(timezone))}${loading ? '' : `, ${day.records.length} ${day.records.length === 1 ? 'appointment' : 'appointments'}`}`}
									onclick={() => onDay(day.date)}>{day.date.day}</Button
								>{#if loading}<Skeleton class="h-3 w-12" />{:else if day.records.length}<span
										class="text-[10px] text-muted-foreground"
										>{day.records.length} {day.records.length === 1 ? 'appt' : 'appts'}</span
									>{/if}
							</div>
							{#if loading}<Skeleton class="mt-1 h-6 w-full" /><Skeleton class="h-6 w-4/5" />
							{:else}{#each day.records.slice(0, 3) as record (record.uid)}<Button
										type="button"
										variant="ghost"
										class={cn(
											'h-auto min-w-0 justify-start gap-1 overflow-hidden rounded-md border-y-0 border-r-0 border-l-2 px-1 py-1 text-left text-foreground',
											appointmentCalendarTone(record.status)
										)}
										title={eventLabel(record)}
										aria-label={eventLabel(record)}
										onclick={() => onView(record.uid)}
										><span class="shrink-0 text-[10px] leading-[14px]"
											>{Date.parse(record.starts_at) < day.date.toDate(timezone).getTime()
												? '←'
												: appointmentCalendarTime(record.starts_at, timezone)}</span
										><span class="min-w-0 truncate text-[11px] leading-[14px] font-medium"
											>{record.patient?.display_name ?? 'Patient unavailable'}</span
										></Button
									>{/each}
								{#if day.records.length > 3}<Button
										type="button"
										variant="ghost"
										size="sm"
										class="h-auto justify-start px-1 py-1 text-xs text-primary"
										aria-label={`View ${day.records.length - 3} more appointments for ${dateLabel.format(day.date.toDate(timezone))}`}
										onclick={() => onDay(day.date)}>+{day.records.length - 3} more</Button
									>{/if}
							{/if}
						</div>{/each}
				</div>
			</div>
		</div>
		{#if !loading}<p class="text-xs text-muted-foreground">
				{records.length}
				{records.length === 1 ? 'appointment' : 'appointments'} across the displayed dates{filtered
					? ' matching the filters'
					: ''}. Counts include appointments continuing into each date. Select a date to open its
				Day timeline.
			</p>
			<CalendarLegend />{/if}
	{/if}
</div>
