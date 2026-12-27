<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField, FormFieldErrors } from '@cariva/ui/components/ui/form/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { RadioField } from '@cariva/ui/components/form-inputs/radio-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useFetchFacilityBeds } from '$lib/hooks/facility/use-fetch-facility-beds';
	import { admissionBed, admissionPatient } from '$lib/utils/admissions';
	import { bedName, sortBeds } from '$lib/utils/beds';
	import { parseError } from '$lib/utils/errorHandler';
	import { PlacePatientFormSchema } from '$lib/validators/admissions';
	import type AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import BedNotice from './bed-notice.svelte';
	import WardRule from './ward-rule.svelte';
	let {
		branchUid,
		item,
		wards,
		startWard,
		refreshing,
		mutation,
		onSave,
		onCancel,
		onDirty
	}: {
		branchUid: string;
		item: AdmissionItem;
		wards: WardOverview[];
		startWard: string;
		refreshing: boolean;
		mutation: AdmissionEditorStore;
		onSave: (item: AdmissionItem, bedUid: string, reason: string) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const name = $derived(admissionPatient(item));
	let refused = $state('');
	const form = superForm(
		{
			ward: untrack(() => item.current_bed?.ward_uid ?? startWard),
			bed: '',
			conflict: false,
			reason: ''
		},
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(PlacePatientFormSchema),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || mutation.locked || refreshing) return;
				refused = bedName(beds.find((bed) => bed.uid === next.data.bed)?.label ?? 'That bed');
				await onSave(item, next.data.bed, next.data.conflict ? next.data.reason : '');
				$data.conflict = mutation.code === 'BED_GENDER_POLICY';
				if (['BED_OCCUPIED', 'BED_UNAVAILABLE'].includes(mutation.code)) $data.bed = '';
			}
		}
	);
	const { form: data, enhance } = form;
	const query = useFetchFacilityBeds(
		() => branchUid,
		() => $data.ward
	);
	const beds = $derived(
		sortBeds(query.data?.pages.flatMap((page) => page.data) ?? []).filter((bed) => bed.is_available)
	);
	const place = $derived(item.current_bed ? `in ${admissionBed(item)}` : 'waiting for a bed');
	const locked = $derived(mutation.locked || refreshing);
	function choose(field: 'ward' | 'bed', value: string) {
		if (mutation.locked) return;
		$data[field] = value;
		if (field === 'ward') $data.bed = '';
		$data.conflict = false;
		$data.reason = '';
		mutation.clear();
	}
	$effect(() => {
		if (
			query.status === 'success' &&
			!query.isFetching &&
			!mutation.locked &&
			!beds.some((bed) => bed.uid === $data.bed)
		)
			untrack(() => {
				if ($data.bed) {
					$data.bed = '';
					$data.conflict = false;
				}
			});
	});
	$effect(() => onDirty(!!$data.bed));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		{#if ['BED_OCCUPIED', 'BED_UNAVAILABLE'].includes(mutation.code)}<BedNotice
				title={mutation.code === 'BED_OCCUPIED'
					? `${refused} was just taken`
					: `${refused} cannot be used now`}
				detail={`${name} is still ${place}. The list below is up to date. Choose another bed.`}
			/>
		{:else if mutation.code === 'BED_ASSIGNMENT_CHANGED'}<BedNotice
				title="This patient’s bed changed"
				detail={`Nothing was saved. ${name} is ${place}. Check this, then try again.`}
			/>
		{:else if mutation.error && !$data.conflict}<BedNotice
				title="The bed was not changed"
				detail={mutation.error}
			/>{/if}
		<fieldset disabled={mutation.locked} class="space-y-4">
			<FormField {form} name="ward"
				><SelectField
					type="single"
					label="Ward"
					placeholder="Choose a ward"
					disabled={mutation.locked}
					selectables={wards
						.filter((option) => option.is_active)
						.map((option) => ({
							value: option.uid,
							label: `${option.name} · ${option.beds.available_beds} available`,
							enable: true
						}))}
					bind:value={() => $data.ward, (value) => choose('ward', value)}
				/></FormField
			>
			{#if $data.ward}<FormField {form} name="bed">
					<p id="available-heading" class="font-medium">Available beds</p>
					{#if query.status === 'pending'}<div
							class="grid grid-cols-2 gap-2"
							role="status"
							aria-label="Loading beds"
						>
							{#each [0, 1, 2, 3] as tile (tile)}<Skeleton class="h-11 w-full" />{/each}
						</div>
					{:else if query.status === 'error'}<EmptyState
							compact
							kind="error"
							title="Couldn’t load beds"
							description={parseError(query.error)}
							onAction={() => {
								void query.refetch();
							}}
						/>
					{:else if beds.length}<RadioField
							aria-labelledby="available-heading"
							class="grid grid-cols-2 gap-2 text-sm"
							disabled={mutation.locked}
							items={beds.map((bed) => ({
								value: bed.uid,
								label: bedName(bed.label),
								description: bed.room_label ?? undefined
							}))}
							bind:value={() => $data.bed, (value) => choose('bed', value)}
						/>
					{:else if !query.hasNextPage}<EmptyState
							compact
							title="No available beds in this ward"
							description="Choose another ward, or try again when a bed is ready."
						/>{/if}
					{#if query.hasNextPage}<Button
							type="button"
							variant="outline"
							disabled={query.isFetching}
							onclick={() => query.fetchNextPage()}>Load more beds</Button
						>{/if}
					<FormFieldErrors />
				</FormField>{/if}
			{#if $data.conflict}<WardRule {branchUid} wardUid={$data.ward} patient={name}>
					<FormField {form} name="reason"
						><TextareaField
							label="Reason for using this ward"
							rows={3}
							maxlength={1000}
							bind:value={$data.reason}
						/></FormField
					>
				</WardRule>{/if}
		</fieldset>
		{#if item.current_bed}<p class="text-muted-foreground">
				{bedName(item.current_bed.bed_label)} goes to cleaning after the transfer.
			</p>{/if}
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		><Button
			type="submit"
			size="lg"
			isLoading={mutation.busy}
			disabled={locked || query.isFetching || !$data.bed}
			>{item.current_bed ? 'Transfer' : 'Assign bed'}</Button
		>
	</div>
</form>
