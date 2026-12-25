<script lang="ts">
	import ErrorState from '$lib/components/error-state.svelte';
	import { parseError } from '$lib/utils/errorHandler';
	import { goto } from '$app/navigation';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { useFetchStaff } from '$lib/hooks/staff/use-fetch-staff.js';
	import StaffDetails from '../components/staff-details.svelte';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ROUTES from '$lib/configs/routes.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import PractitionerScheduleCard from '$lib/components/scheduling/practitioner-schedule-card.svelte';

	let { data } = $props();
	const staff_uid = () => data.staff_uid;

	const staffQuery = useFetchStaff(staff_uid);
	const canReadSchedule = $derived(
		stores.PermissionStore.can(PERMISSIONS.PRACTITIONER_AVAILABILITY_READ)
	);
</script>

<section>
	{#if staffQuery.status === 'success' && staffQuery.data}
		<div class="flex flex-col gap-4">
			<div>
				<button class="flex items-center gap-2" onclick={() => goto(ROUTES.STAFF.resolve())}>
					<ChevronLeftIcon class="size-3" />
					<Heading level="h3">Staff Details</Heading>
				</button>
				<Paragraph muted>Staff / {staffQuery.data.last_name} {staffQuery.data.first_name}</Paragraph
				>
			</div>
			<section
				class={canReadSchedule
					? 'grid grid-cols-1 gap-3 md:grid-cols-[.6fr_.4fr]'
					: 'grid grid-cols-1 gap-3'}
			>
				{#if canReadSchedule}<div class="flex flex-col gap-3">
						{#key staffQuery.data.uid}<PractitionerScheduleCard
								practitioner={staffQuery.data}
							/>{/key}
					</div>{/if}

				<StaffDetails data={staffQuery.data} />
			</section>
		</div>
	{:else if staffQuery.status === 'error'}<ErrorState
			title="Couldn’t load staff details"
			description={parseError(staffQuery.error)}
			onretry={() => {
				void staffQuery.refetch();
			}}
		/>
	{/if}
</section>
