<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { facility } from '$lib/hooks/facility/fetch-key-factory';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { canReadEncounters, encounterDate } from '$lib/utils/encounter-workspace';
	import { admissionSources, canChooseBed } from '$lib/utils/admissions';
	import { AdmitFormSchema } from '$lib/validators/admissions';
	import { parseError } from '$lib/utils/errorHandler';
	import type AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import NoteDraftsAlert from './note-drafts-alert.svelte';
	let {
		context,
		visit,
		mutation,
		onSave,
		onCancel,
		onDirty,
		onNotes
	}: {
		context: AdmitContext;
		visit: EncounterItem | null;
		mutation: AdmissionEditorStore;
		onSave: (payload: CreateAdmissionPayload) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
		onNotes?: () => void;
	} = $props();
	const initial = untrack(() => ({
		source: (visit && visit.encounter_class !== 'inpatient' ? visit.encounter_class : '') as
			| AdmissionSource
			| '',
		attending: '',
		reason: '',
		bed: 'later'
	}));
	const form = superForm(
		{ ...initial },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(AdmitFormSchema),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || mutation.locked) return;
				await onSave({
					patient_uid: context.patientUid,
					source: next.data.source as AdmissionSource,
					attending_uid: next.data.attending || null,
					reason_for_admission: next.data.reason,
					source_encounter_uid: visit?.uid ?? null,
					bed_uid: next.data.bed === 'later' ? null : next.data.bed
				});
				if (mutation.code.startsWith('BED_')) $data.bed = 'later';
			}
		}
	);
	const { form: data, enhance } = form;
	const canPickDoctor = $derived(
		canReadEncounters(stores, context.branchUid) &&
			stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_UPDATE)
	);
	let search = $state('');
	const debounced = useDebounce(() => search.trim());
	const doctors = useSelectPages<EncounterPersonSummary>(
		() =>
			encounters.workspace(context.tenantUid, context.branchUid, 'practitioners', {
				q: debounced.value || undefined,
				limit: 10,
				offset: 0
			}),
		() => canPickDoctor
	);
	const canPickBed = $derived(canChooseBed(stores));
	let bedSearch = $state('');
	const beds = useSelectPages<BedItem>(
		() => facility.getBeds(context.branchUid, { is_available: true, limit: 100, offset: 0 }),
		() => canPickBed,
		(bed) => bed.branch_uid === context.branchUid
	);
	const bedOptions = $derived(
		(beds.data?.pages.flatMap((page) => page.data) ?? [])
			.filter((bed) => bed.is_available)
			.map((bed) => ({ value: bed.uid, label: `${bed.ward_name} · ${bed.label}` }))
			.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
	);
	$effect(() => onDirty(JSON.stringify($data) !== JSON.stringify(initial)));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		{#if visit}<div class="space-y-1 rounded-xl border bg-primary/5 p-4">
				<p class="font-semibold">This completes the current visit and starts a hospital stay.</p>
				<p class="text-muted-foreground">
					{visit.encounter_no} · started {encounterDate(visit.started_at, context.timezone)}
				</p>
			</div>{/if}
		{#if mutation.code === 'ENCOUNTER_HAS_NOTE_DRAFTS'}<NoteDraftsAlert
				title="Finish the note draft first"
				detail="Nothing was saved. This visit has a clinical note draft. Finalize or discard it, then admit the patient."
				onOpen={onNotes}
			/>
		{:else if mutation.error}<p
				role="alert"
				class="rounded-xl border border-destructive p-4 break-words"
			>
				{mutation.error}
			</p>{/if}
		<fieldset disabled={mutation.locked} class="space-y-4">
			<FormField {form} name="source"
				><SelectField
					type="single"
					label="Where the patient came from"
					placeholder="Choose one"
					disabled={mutation.locked}
					selectables={Object.entries(admissionSources).map(([value, label]) => ({
						value,
						label,
						enable: true
					}))}
					bind:value={$data.source}
				/></FormField
			>
			{#if canPickDoctor}<FormField {form} name="attending"
					><SearchableSelectField
						label="Attending doctor (optional)"
						placeholder="Select a doctor"
						filterMode="remote"
						disabled={mutation.locked}
						bind:value={$data.attending}
						options={(doctors.data?.pages.flatMap((page) => page.data) ?? []).map((person) => ({
							value: person.uid,
							label: person.display_name
						}))}
						{search}
						onSearchChange={(value) => (search = value)}
						isLoading={doctors.isPending && !search.trim()}
						isSearching={search.trim() !== debounced.value ||
							(doctors.isFetching && !doctors.isFetchingNextPage)}
						isLoadingMore={doctors.isFetchingNextPage}
						hasMore={!!doctors.hasNextPage}
						onLoadMore={() => {
							void doctors.fetchNextPage();
						}}
						error={doctors.isError ? parseError(doctors.error) : ''}
						onRetry={() => {
							if (doctors.isFetchNextPageError) void doctors.fetchNextPage();
							else void doctors.refetch();
						}}
						labels={{
							empty: 'No doctors are assigned to this branch.',
							noResults: 'No matching doctors.'
						}}
					/></FormField
				>
			{:else}<p class="text-muted-foreground">
					No attending doctor will be recorded. Your access does not let you choose one.
				</p>{/if}
			<FormField {form} name="reason"
				><TextareaField
					label="Reason for admission"
					rows={3}
					bind:value={$data.reason}
				/></FormField
			>
			{#if canPickBed}<FormField {form} name="bed"
					><SearchableSelectField
						label="Bed (optional)"
						placeholder="Choose a bed"
						disabled={mutation.locked}
						bind:value={$data.bed}
						options={[{ value: 'later', label: 'Assign a bed later' }, ...bedOptions]}
						bind:search={bedSearch}
						isLoading={beds.isPending}
						isLoadingMore={beds.isFetchingNextPage}
						hasMore={!!beds.hasNextPage}
						onLoadMore={() => {
							void beds.fetchNextPage();
						}}
						error={beds.isError ? parseError(beds.error) : ''}
						onRetry={() => {
							if (beds.isFetchNextPageError) void beds.fetchNextPage();
							else void beds.refetch();
						}}
						description={beds.isSuccess && !bedOptions.length
							? 'No beds are available now.'
							: undefined}
						labels={{ noResults: 'No matching beds.' }}
					/></FormField
				>{/if}
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		><Button type="submit" size="lg" disabled={mutation.locked} isLoading={mutation.busy}
			>Admit patient</Button
		>
	</div>
</form>
