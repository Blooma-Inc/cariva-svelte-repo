<script lang="ts">
	import { CalendarDate } from '@internationalized/date';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import CalendarView from '$lib/components/appointments/appointment-calendar-view.svelte';
	import MonthView from '$lib/components/appointments/appointment-month-view.svelte';
	import { appointmentWeek } from '$lib/utils/appointment-calendar';
	import { appointmentDay } from '$lib/utils/appointment-booking';
	const timezone = 'Africa/Lagos';
	let date = $state(new CalendarDate(2026, 11, 27));
	let previewView = $state<'day' | 'week' | 'month'>('week');
	let previewState = $state('appointments');
	let notice = $state('Local preview data. No patient records are changed.');
	const week = $derived(appointmentWeek(date, timezone));
	function example(
		uid: string,
		day: number,
		hour: number,
		minutes: number,
		name: string,
		status: AppointmentStatus = 'booked'
	): AppointmentListItem {
		const starts = week.days[day].toDate(timezone).getTime() + hour * 3600000;
		return {
			uid,
			starts_at: new Date(starts).toISOString(),
			ends_at: new Date(starts + minutes * 60000).toISOString(),
			created_at: new Date(starts).toISOString(),
			updated_at: new Date(starts).toISOString(),
			branch_uid: 'demo-branch',
			tenant_uid: 'demo-tenant',
			patient_uid: uid,
			practitioner_uid: 'demo-practitioner',
			branch_healthcare_service_uid: 'demo-service',
			patient_tenant_link_uid: uid,
			status,
			patient: { uid, display_name: name, patient_no: 'DEMO-001' },
			practitioner: { uid: 'demo-practitioner', display_name: 'Dr. Example' },
			service: {
				branch_healthcare_service_uid: 'demo-service',
				healthcare_service_uid: 'demo-catalogue',
				name: 'Therapy'
			},
			allowed_actions: []
		};
	}
	const records = $derived([
		example('a', 0, 9, 60, 'Ada Test'),
		example('b', 0, 9.5, 30, 'Patient Example'),
		example('c', 1, 10, 30, 'Demo Patient', 'arrived'),
		example('d', 2, 11, 90, 'Patient Four', 'checked-in'),
		example('e', 3, 14, 60, 'Patient Five', 'fulfilled'),
		example('f', 4, 9, 30, 'Patient Six', 'cancelled'),
		example('g', 5, 23.5, 90, 'Overnight Example'),
		example('h', 0, 11, 30, 'Demo Eight'),
		example('i', 0, 11.5, 30, 'Demo Nine'),
		example('j', 0, 12, 30, 'Demo Ten'),
		example('k', 0, 12.5, 30, 'Demo Eleven')
	]);
	const day = $derived(appointmentDay(date.toString(), timezone));
	const visibleRecords = $derived(
		previewView !== 'day'
			? records
			: records.filter(
					(record) =>
						day &&
						Date.parse(record.starts_at) < Date.parse(day.ends_at) &&
						Date.parse(record.ends_at) > Date.parse(day.starts_at)
				)
	);
</script>

<svelte:head><title>Appointment calendars · Cariva</title></svelte:head>
<main class="min-h-screen space-y-5 bg-background p-5 text-foreground sm:p-10">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold">
				{previewView === 'month'
					? 'Monthly appointments'
					: previewView === 'day'
						? 'Daily appointments'
						: 'Weekly appointments'}
			</h1>
			<p class="text-sm text-muted-foreground">
				{previewView === 'month'
					? `${date.year}-${String(date.month).padStart(2, '0')}`
					: previewView === 'day'
						? date.toString()
						: `${week.start.toString()} – ${week.days[6].toString()}`} · {timezone}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<Button
				variant={previewView === 'day' ? 'secondary' : 'outline'}
				onclick={() => (previewView = 'day')}>Day</Button
			><Button
				variant={previewView === 'week' ? 'secondary' : 'outline'}
				onclick={() => (previewView = 'week')}>Week</Button
			><Button
				variant={previewView === 'month' ? 'secondary' : 'outline'}
				onclick={() => (previewView = 'month')}>Month</Button
			>
			{#each ['appointments', 'loading', 'empty', 'error'] as option (option)}<Button
					variant={previewState === option ? 'secondary' : 'outline'}
					onclick={() => (previewState = option)}>{option}</Button
				>{/each}<Button
				variant="outline"
				onclick={() =>
					(date =
						previewView === 'month'
							? date.set({ day: 1 }).subtract({ months: 1 })
							: date.subtract({ days: previewView === 'day' ? 1 : 7 }))}
				>Previous {previewView}</Button
			><Button
				variant="outline"
				onclick={() =>
					(date =
						previewView === 'month'
							? date.set({ day: 1 }).add({ months: 1 })
							: date.add({ days: previewView === 'day' ? 1 : 7 }))}>Next {previewView}</Button
			>
		</div>
	</div>
	{#if previewView === 'month'}<MonthView
			{date}
			{timezone}
			records={previewState === 'empty' ? [] : visibleRecords}
			loading={previewState === 'loading'}
			error={previewState === 'error' ? 'This is a preview of a failed request.' : ''}
			filtered={false}
			onretry={() => (previewState = 'appointments')}
			onView={(uid) =>
				(notice = `Selected ${uid}. The application opens the appointment details sheet here.`)}
			onDay={(day) => {
				date = day;
				previewView = 'day';
				notice = `Selected ${day.toString()}. The application opens this day’s timeline here.`;
			}}
			onClear={() => (previewState = 'appointments')}
		/>
	{:else}
		<CalendarView
			view={previewView}
			{date}
			{timezone}
			records={previewState === 'empty' ? [] : visibleRecords}
			loading={previewState === 'loading'}
			error={previewState === 'error' ? 'This is a preview of a failed request.' : ''}
			filtered={false}
			onretry={() => (previewState = 'appointments')}
			onView={(uid) =>
				(notice = `Selected ${uid}. The application opens the appointment details sheet here.`)}
			onDay={(day) => {
				date = day;
				previewView = 'day';
				notice = `Selected ${day.toString()}. The application opens this day’s list here.`;
			}}
			onClear={() => (previewState = 'appointments')}
		/>
	{/if}
	<p role="status" class="text-sm text-muted-foreground">{notice}</p>
</main>
