<script lang="ts">
	import { cn } from '@cariva/ui/utils';
	import { appointmentCalendarTone } from '$lib/utils/appointment-calendar';
</script>

<div
	class="flex flex-wrap gap-3 text-xs text-muted-foreground"
	aria-label="Appointment status colours"
>
	{#each [{ label: 'Booked', status: 'booked' }, { label: 'Arrived / checked in', status: 'arrived' }, { label: 'Encounter started', status: 'fulfilled' }, { label: 'Cancelled / no-show', status: 'cancelled' }] as item (item.status)}<span
			class="flex items-center gap-1.5"
			><span
				aria-hidden="true"
				class={cn(
					'size-2 rounded-full border-2',
					appointmentCalendarTone(item.status as AppointmentStatus)
				)}
			></span>{item.label}</span
		>{/each}
</div>
