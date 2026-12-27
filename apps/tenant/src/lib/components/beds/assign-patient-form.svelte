<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField, FormFieldErrors } from '@cariva/ui/components/ui/form/index.js';
	import { DataTableSearch } from '@cariva/ui/components/data-table/index.js';
	import { RadioField } from '@cariva/ui/components/form-inputs/radio-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { useAdmissions } from '$lib/hooks/admissions/use-admissions';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { admissionPatient, canActOnAdmission } from '$lib/utils/admissions';
	import { bedName } from '$lib/utils/beds';
	import { encounterDate } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import { AssignPatientFormSchema } from '$lib/validators/admissions';
	import type AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import BedNotice from './bed-notice.svelte';
	import WardRule from './ward-rule.svelte';
	let {
		scope,
		timezone,
		bed,
		mutation,
		onSave,
		onOtherBed,
		onCancel,
		onDirty
	}: {
		scope: AdmissionScope;
		timezone: string;
		bed: BedItem;
		mutation: AdmissionEditorStore;
		onSave: (item: AdmissionItem, bedUid: string, reason: string) => Promise<void>;
		onOtherBed?: (item: AdmissionItem) => void;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const name = $derived(bedName(bed.label));
	let chosen = $state.raw<AdmissionItem | null>(null);
	let taken = $state(false);
	const form = superForm(
		{ search: '', admission: '', conflict: false, reason: '' },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(AssignPatientFormSchema),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || mutation.locked || taken || chosen?.uid !== next.data.admission) return;
				await onSave(chosen, bed.uid, next.data.conflict ? next.data.reason : '');
				$data.conflict = mutation.code === 'BED_GENDER_POLICY';
				taken = ['BED_OCCUPIED', 'BED_UNAVAILABLE'].includes(mutation.code);
			}
		}
	);
	const { form: data, enhance } = form;
	const search = useDebounce(() => $data.search.trim());
	const waiting = useAdmissions(
		() => scope,
		() => ({
			status: 'admitted',
			has_bed: false,
			q: search.value || undefined,
			limit: 50,
			offset: 0
		})
	);
	const patients = $derived(
		(waiting.data?.data ?? []).filter((item) =>
			canActOnAdmission(stores, scope, item, 'assign_bed')
		)
	);
	function choose(uid: string) {
		if (mutation.locked) return;
		$data.admission = uid;
		$data.conflict = false;
		$data.reason = '';
		chosen = patients.find((item) => item.uid === uid) ?? null;
		mutation.clear();
	}
	$effect(() => {
		if (
			waiting.isSuccess &&
			!waiting.isFetching &&
			!mutation.locked &&
			!patients.some((item) => item.uid === $data.admission)
		)
			untrack(() => {
				if (!$data.admission || taken) return;
				$data.admission = '';
				$data.conflict = false;
				$data.reason = '';
				chosen = null;
			});
	});
	$effect(() => onDirty(!!$data.admission));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		{#if taken}<BedNotice
				title={mutation.code === 'BED_OCCUPIED'
					? `${name} was just taken`
					: `${name} cannot be used now`}
				detail={`Nothing was saved. ${chosen ? admissionPatient(chosen) : 'The patient'} is still waiting for a bed.`}
			/>
		{:else if mutation.code === 'BED_ASSIGNMENT_CHANGED'}<BedNotice
				title="This patient’s bed changed"
				detail="Nothing was saved. The list below is up to date. Check it, then try again."
			/>
		{:else if mutation.error && !$data.conflict}<BedNotice
				title="The bed was not assigned"
				detail={mutation.error}
			/>{/if}
		<fieldset disabled={mutation.locked || taken} class="space-y-4">
			<FormField {form} name="search"
				><DataTableSearch
					aria-label="Search patients waiting for a bed"
					placeholder="Search by name or patient number"
					type="search"
					class="h-11 max-w-none"
					bind:value={$data.search}
				/></FormField
			>
			<FormField {form} name="admission">
				<p id="waiting-heading" class="font-medium">Waiting for a bed</p>
				{#if waiting.isPending}<div class="space-y-2" role="status" aria-label="Loading patients">
						{#each [0, 1, 2] as row (row)}<Skeleton class="h-16 w-full" />{/each}
					</div>
				{:else if waiting.isError}<EmptyState
						compact
						kind="error"
						title="Couldn’t load patients"
						description={`${parseError(waiting.error).replace(/[.\s]*$/, '.')} This does not mean nobody is waiting.`}
						onAction={() => {
							void waiting.refetch();
						}}
					/>
				{:else if !patients.length}<EmptyState
						compact
						kind={search.value ? 'no-results' : 'empty'}
						title={search.value ? 'No matching patients' : 'Nobody is waiting for a bed'}
						description={search.value
							? 'Try another name or number.'
							: 'Patients appear here after they are admitted without a bed.'}
					/>
				{:else}<RadioField
						aria-labelledby="waiting-heading"
						class="grid gap-2 text-sm"
						disabled={mutation.locked || taken}
						items={patients.map((item) => ({
							value: item.uid,
							label: admissionPatient(item),
							description: `${item.patient?.patient_no ?? 'Patient number unavailable'} · admitted ${encounterDate(item.admitted_at, timezone)}`
						}))}
						bind:value={() => $data.admission, choose}
					/>
					{#if (waiting.data?.meta.total ?? 0) > (waiting.data?.data.length ?? 0)}<p
							class="text-xs text-muted-foreground"
						>
							Showing the {waiting.data?.data.length} newest of {waiting.data?.meta.total}. Search
							to find others.
						</p>{/if}{/if}
				<FormFieldErrors />
			</FormField>
			{#if $data.conflict && chosen}<WardRule
					branchUid={scope.branchUid}
					wardUid={bed.ward_uid}
					patient={admissionPatient(chosen)}
				>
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
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" size="lg" variant="secondary" disabled={mutation.busy} onclick={onCancel}
			>Cancel</Button
		>{#if taken && chosen && onOtherBed}<Button
				type="button"
				size="lg"
				onclick={() => chosen && onOtherBed(chosen)}>Choose another bed</Button
			>
		{:else}<Button
				type="submit"
				size="lg"
				isLoading={mutation.busy}
				disabled={mutation.locked || taken || waiting.isFetching || !$data.admission}
				>Assign {name}</Button
			>{/if}
	</div>
</form>
