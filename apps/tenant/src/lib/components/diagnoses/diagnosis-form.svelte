<script lang="ts">
	import { untrack } from 'svelte';
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { useDiagnoses, useDiagnosisCodes } from '$lib/hooks/diagnoses/use-diagnoses';
	import { DiagnosisSchema } from '$lib/validators/diagnoses';
	import { clinicalStatuses, verificationStatuses, diagnosisLabel } from '$lib/utils/diagnoses';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		context,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		context: DiagnosisContext;
		locked: boolean;
		onSave: (data: CreateDiagnosis, primary?: DiagnosisItem) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const original = untrack(() => context.diagnosis);
	const initial = untrack(() => ({
		code_uid: original?.code_uid ?? '',
		code_version: original?.code_version ?? '',
		clinical_status: original?.clinical_status ?? '',
		verification_status:
			original?.verification_status === 'entered-in-error'
				? ''
				: (original?.verification_status ?? ''),
		priority: original?.priority ?? 'secondary',
		supporting_notes: original?.supporting_notes ?? '',
		replace_primary_confirmed: false
	}));
	const form = superForm(
		{ ...initial },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(
				DiagnosisSchema.extend({
					supporting_notes: z.string().trim().max(4000),
					replace_primary_confirmed: z.boolean()
				})
			),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || disabled || (replacement && !next.data.replace_primary_confirmed))
					return;
				const payload = DiagnosisSchema.parse(next.data);
				await onSave(
					{ ...payload, supporting_notes: payload.supporting_notes || null },
					replacement
				);
			}
		}
	);
	const { form: data, enhance } = form;
	let search = $state('');
	let offset = $state(0);
	const debounced = useDebounce(() => search.trim());
	let loaded = $state<{ search: string; items: DiagnosisCodeItem[]; total: number }>({
		search: '',
		items: [],
		total: 0
	});
	let selected = $state<{ value: string; label: string } | null>(
		original
			? {
					value: original.code_uid,
					label: `${original.display} · ${original.code} (${original.code_version})`
				}
			: null
	);
	const catalog = useDiagnosisCodes(
		() => ({ search: debounced.value, limit: 20, offset }),
		() => !locked
	);
	const primaries = useDiagnoses(
		() => context,
		() => ({ limit: 1, offset: 0 }),
		() => !locked
	);
	const primary = $derived(
		primaries.data?.data.find(
			(item) => item.priority === 'primary' && item.verification_status !== 'entered-in-error'
		)
	);
	const replacement = $derived(
		original &&
			original.priority !== 'primary' &&
			$data.priority === 'primary' &&
			primary &&
			primary.uid !== original.uid
			? primary
			: undefined
	);
	let replacementBaseline = '';
	$effect(() => {
		const baseline = replacement
			? `${replacement.uid}:${replacement.revision}:${replacement.relationship_revision}`
			: '';
		untrack(() => {
			if (baseline !== replacementBaseline) {
				replacementBaseline = baseline;
				$data.replace_primary_confirmed = false;
			}
		});
	});
	const disabled = $derived(
		locked || primaries.isPending || primaries.isError || primaries.isFetching
	);
	$effect(() => {
		const q = debounced.value;
		untrack(() => {
			offset = 0;
			loaded = { search: q, items: [], total: 0 };
		});
	});
	$effect(() => {
		const response = catalog.data;
		const fetching = catalog.isFetching;
		const q = debounced.value;
		const page = offset;
		if (
			!response ||
			fetching ||
			response.requestParams.search !== q ||
			response.requestParams.offset !== page
		)
			return;
		untrack(() => {
			const previous = page > 0 && loaded.search === q ? loaded.items : [];
			loaded = {
				search: q,
				total: response.meta?.total ?? 0,
				items: [
					...new Map([...previous, ...response.data].map((item) => [item.uid, item])).values()
				]
			};
		});
	});
	const candidates = $derived(loaded.search === debounced.value ? loaded.items : []);
	const options = $derived(
		candidates.map((item) => ({
			value: item.uid,
			label: `${item.display} · ${item.code} (${item.version})`
		}))
	);
	const statusOptions = clinicalStatuses.map((value) => ({
		value,
		label: diagnosisLabel(value),
		enable: true
	}));
	const certaintyOptions = verificationStatuses.map((value) => ({
		value,
		label: diagnosisLabel(value),
		enable: true
	}));
	$effect(() => onDirty(JSON.stringify($data) !== JSON.stringify(initial)));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<p class="text-sm text-muted-foreground">
			Record the diagnosis assessed during this visit. Saving does not add it to the ongoing problem
			list.
		</p>
		{#if primaries.isError}<EmptyState
				compact
				kind="error"
				title="Couldn’t check the current primary diagnosis"
				description={parseError(primaries.error)}
				onAction={() => {
					void primaries.refetch();
				}}
			/>{/if}
		<fieldset {disabled} class="space-y-4">
			<FormField {form} name="code_uid"
				><SearchableSelectField
					label="Diagnosis"
					placeholder="Search ICD-11 by name or code"
					value={$data.code_uid}
					selectedOption={selected}
					{options}
					filterMode="remote"
					{search}
					onSearchChange={(next) => (search = next)}
					isLoading={catalog.isPending && !search.trim()}
					isSearching={search.trim() !== debounced.value || (catalog.isFetching && offset === 0)}
					isLoadingMore={catalog.isFetching && offset > 0}
					error={catalog.isError ? parseError(catalog.error) : ''}
					onRetry={() => {
						void catalog.refetch();
					}}
					hasMore={candidates.length < loaded.total}
					onLoadMore={() => {
						if (!catalog.isFetching) offset += 20;
					}}
					labels={{
						empty: 'No selectable diagnoses available.',
						noResults: 'No matching diagnoses.'
					}}
					onValueChange={(value) => {
						if (!value) {
							$data.code_uid = '';
							$data.code_version = '';
							selected = null;
							return;
						}
						const item = candidates.find((row) => row.uid === value);
						if (item) {
							$data.code_uid = item.uid;
							$data.code_version = item.version;
							selected = {
								value: item.uid,
								label: `${item.display} · ${item.code} (${item.version})`
							};
						}
					}}
				/></FormField
			>
			{#if $data.code_version}<p class="text-xs text-muted-foreground">
					ICD-11 MMS · Release {$data.code_version}
				</p>{/if}
			<FormField {form} name="verification_status"
				><SelectField
					type="single"
					label="Diagnostic certainty"
					placeholder="Select certainty"
					selectables={certaintyOptions}
					bind:value={$data.verification_status}
					description="How certain is this diagnosis?"
				/></FormField
			>
			<FormField {form} name="clinical_status"
				><SelectField
					type="single"
					label="Clinical status"
					placeholder="Select clinical status"
					selectables={statusOptions}
					bind:value={$data.clinical_status}
					description="The condition’s current state, independent of diagnostic certainty."
				/></FormField
			>
			<FormField {form} name="priority"
				><SelectField
					type="single"
					label="Visit priority"
					placeholder="Select priority"
					selectables={[
						{ value: 'secondary', label: 'Secondary', enable: true },
						{ value: 'primary', label: 'Primary', enable: !!original || !primary }
					]}
					bind:value={$data.priority}
				/></FormField
			>
			{#if !original && primary}<p class="text-xs text-muted-foreground">
					This visit already has a primary diagnosis. Save this entry as secondary, then edit it to
					replace the primary if needed.
				</p>{/if}
			{#if replacement}<div class="space-y-3 rounded-xl border p-4">
					<p class="text-sm">
						Making this primary will change “{replacement.display}” to secondary.
					</p>
					<FormField {form} name="replace_primary_confirmed"
						><CheckField
							label="I confirm replacing the current primary diagnosis."
							bind:checked={$data.replace_primary_confirmed}
						/></FormField
					>
				</div>{/if}
			<FormField {form} name="supporting_notes"
				><TextareaField
					label="Supporting notes (optional)"
					rows={4}
					maxlength={4000}
					bind:value={$data.supporting_notes}
				/></FormField
			>
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}>Cancel</Button
		><Button
			type="submit"
			disabled={disabled || (!!replacement && !$data.replace_primary_confirmed)}
			>{original ? 'Save changes' : 'Record diagnosis'}</Button
		>
	</div>
</form>
