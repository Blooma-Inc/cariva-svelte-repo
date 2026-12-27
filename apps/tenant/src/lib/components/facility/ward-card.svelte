<script lang="ts" module>
	interface WardCardProps {
		ward: WardOverview;
		branchUid: string;
		branchName: string;
		timezone: string;
		onEdit?: () => void;
	}
</script>

<script lang="ts">
	import { Card, CardContent } from '@cariva/ui/components/ui/card/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Heading, Paragraph } from '@cariva/ui/components/ui/typography/index.js';
	import { wardPatients } from '$lib/utils/beds';
	import WardBeds from './ward-beds.svelte';

	let { ward, branchUid, branchName, timezone, onEdit }: WardCardProps = $props();
</script>

<Card class="min-w-0">
	<CardContent class="flex flex-col gap-4">
		<div class="flex items-start justify-between gap-2">
			<div>
				<Heading level="h3">{ward.name}</Heading>
				<Paragraph size="sm" muted
					>{ward.location_note ?? 'Location not specified'} · {wardPatients[ward.gender_policy] ??
						'Gender rule not known'}</Paragraph
				>
			</div>
			{#if !ward.is_active}<Badge variant="secondary">Inactive</Badge>{/if}
		</div>
		<div class="flex items-center justify-between gap-2 text-sm">
			<span>Occupied: {ward.beds.occupied_beds} of {ward.beds.total_beds}</span>
			<span>{ward.beds.available_beds} available</span>
		</div>
		<WardBeds {branchUid} {branchName} {timezone} {ward} />
		{#if onEdit}<div class="flex flex-wrap gap-2">
				<Button variant="ghost" aria-label={`Edit ${ward.name}`} onclick={onEdit}>Edit ward</Button>
			</div>{/if}
	</CardContent>
</Card>
