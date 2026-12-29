<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import {
		useMedicationCatalogue,
		useMedicationOptions,
		useMedication
	} from '$lib/hooks/prescriptions/use-prescriptions';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import {
		PrescriptionLineSchema,
		prescribingRoutes,
		prescribingUnits
	} from '$lib/validators/prescriptions';
	import { medicationName, medicationSource, prescriptionLabel } from '$lib/utils/prescriptions';
	import {
		emptyPrescriptionDraft,
		prescriptionDraftSchema,
		prescriptionLine
	} from '$lib/utils/prescription-schedule';
	import { parseError } from '$lib/utils/errorHandler';
	import ScheduleFields from './schedule-fields.svelte';
	let {
		id,
		context,
		entry,
		locked,
		ready = $bindable(false),
		onAdd,
		onDirty
	}: {
		id: string;
		context: PrescriptionContext;
		entry?: PrescriptionEntry;
		locked: boolean;
		ready: boolean;
		onAdd: (entry: PrescriptionEntry) => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const initial = untrack(() => $state.snapshot(entry)?.draft ?? emptyPrescriptionDraft);
	let formError = $state('');
	const form = superForm(structuredClone(initial), {
		id: 'prescription-line',
		SPA: true,
		resetForm: false,
		dataType: 'json',
		validators: zod4Client(
			untrack(() => prescriptionDraftSchema(context.timezone, context.inpatient))
		),
		onUpdated: ({ form: next }) => {
			if (!next.valid || !ready || !product) return;
			const parsed = PrescriptionLineSchema.safeParse(
				prescriptionLine(next.data, product, context.timezone)
			);
			if (!parsed.success) {
				formError = parsed.error.issues.map((i) => i.message).join(' ');
				return;
			}
			formError = '';
			onAdd({
				id: entry?.id ?? crypto.randomUUID(),
				name: name ?? product.display,
				draft: structuredClone(next.data),
				line: parsed.data
			});
		}
	});
	const { form: data, enhance } = form;
	let search = $state(''),
		offset = $state(0);
	const debounced = useDebounce(() => search.trim());
	const validSearch = $derived(!debounced.value || debounced.value.length >= 2);
	const catalogue = useMedicationCatalogue(
		() => ({
			...(debounced.value ? { q: debounced.value } : {}),
			limit: 20,
			offset,
			selectable_only: true
		}),
		() => !locked && validSearch
	);
	const options = useMedicationOptions(() => !locked);
	const medication = useMedication(
		() => $data.medication_uid,
		() => !locked
	);
	const product = $derived(
		medication.data?.data.uid === $data.medication_uid ? medication.data.data : undefined
	);
	let selected = $state<{ value: string; label: string } | null>(
		untrack(() => (entry ? { value: entry.line.medication_uid, label: entry.name } : null))
	);
	const name = $derived(
		selected?.value === product?.uid ? selected?.label : product && medicationName(product)
	);
	let loaded = $state<{ search: string; items: PrescriptionCatalogueItem[]; total: number }>({
		search: '',
		items: [],
		total: 0
	});
	$effect(() => {
		const q = debounced.value;
		untrack(() => {
			offset = 0;
			loaded = { search: q, items: [], total: 0 };
		});
	});
	$effect(() => {
		const response = catalogue.data,
			fetching = catalogue.isFetching,
			q = debounced.value,
			page = offset;
		if (
			!response ||
			fetching ||
			(response.requestParams as { q?: string }).q !== (q || undefined) ||
			(response.requestParams as { offset: number }).offset !== page
		)
			return;
		untrack(() => {
			loaded = {
				search: q,
				total: response.meta?.total ?? 0,
				items: [
					...new Map(
						[...(page && loaded.search === q ? loaded.items : []), ...response.data.items].map(
							(i) => [i.uid, i]
						)
					).values()
				]
			};
		});
	});
	const candidates = $derived(loaded.search === debounced.value ? loaded.items : []);
	const units = $derived(
		(options.data?.data.dose_units ?? [])
			.filter((i) => product?.dose_units.includes(i.code) && includes(prescribingUnits, i.code))
			.map((i) => ({ value: i.code, label: i.display, enable: true }))
	);
	const routes = $derived(
		(options.data?.data.routes ?? [])
			.filter((i) => product?.routes.includes(i.code) && includes(prescribingRoutes, i.code))
			.map((i) => ({ value: i.code, label: i.display, enable: true }))
	);
	function includes(values: readonly string[], value: string) {
		return values.includes(value);
	}
	$effect(() => {
		const unit = units.length === 1 ? units[0].value : '',
			route = routes.length === 1 ? routes[0].value : '';
		untrack(() => {
			if (unit && !$data.dose_unit) $data.dose_unit = unit;
			if (route && !$data.route) $data.route = route;
		});
	});
	const reads = $derived({
		data: !!options.data,
		fetching: [medication.isFetching, options.isFetching],
		failed: [medication.isError, options.isError]
	});
	const complete = $derived(
		reads.data && !reads.fetching.includes(true) && !reads.failed.includes(true)
	);
	$effect(() => {
		ready =
			!locked &&
			complete &&
			!!product?.is_active &&
			product.is_selectable &&
			units.length > 0 &&
			routes.length > 0;
	});
	$effect(() => onDirty(JSON.stringify($data) !== JSON.stringify(initial)));
</script>

<form {id} use:enhance>
	{#if formError}<p role="alert" class="mb-4 text-sm text-destructive">{formError}</p>{/if}
	<fieldset disabled={locked} class="min-w-0 space-y-4">
		<FormField {form} name="medication_uid"
			><SearchableSelectField
				label="Medication"
				placeholder="Search by name, brand or RxCUI"
				value={$data.medication_uid}
				selectedOption={selected}
				options={candidates.map((i) => ({
					value: i.uid,
					label: medicationName(i)
				}))}
				filterMode="remote"
				{search}
				onSearchChange={(v) => (search = v)}
				isLoading={catalogue.isPending && validSearch}
				isSearching={search.trim() !== debounced.value || (catalogue.isFetching && offset === 0)}
				isLoadingMore={catalogue.isFetching && offset > 0}
				error={catalogue.isError ? parseError(catalogue.error) : ''}
				onRetry={() => {
					void catalogue.refetch();
				}}
				hasMore={candidates.length < loaded.total}
				onLoadMore={() => {
					if (!catalogue.isFetching) offset += 20;
				}}
				labels={{
					empty: validSearch
						? 'No selectable medications available.'
						: 'Enter at least two characters.',
					noResults: 'No matching medications.'
				}}
				onValueChange={(value) => {
					const item = candidates.find((i) => i.uid === value);
					$data.medication_uid = item?.uid ?? '';
					$data.matched_alias = item?.matched_alias ?? '';
					$data.dose_unit = '';
					$data.route = '';
					selected = item ? { value: item.uid, label: medicationName(item) } : null;
				}}
			/></FormField
		>
		{#if catalogue.data?.data.ready === false}<EmptyState
				compact
				title="Medication catalogue not loaded"
				description="The catalogue needs to be loaded before prescribing is available."
			/>{/if}
		{#if catalogue.data?.data.attribution}<p class="text-xs text-muted-foreground">
				{catalogue.data.data.attribution}
			</p>{/if}
		{#if medication.isFetching}<Skeleton
				class="h-20 w-full"
			/>{:else if medication.isError}<EmptyState
				compact
				kind="error"
				title="Couldn’t verify this medication"
				description={parseError(medication.error)}
				onAction={() => {
					void medication.refetch();
				}}
			/>{:else if product}<div class="space-y-2 rounded-xl border p-4 text-sm">
				<p class="font-semibold break-words">{name}</p>
				{#if name !== product.display}<p class="break-words">
						Catalogue name: {product.display}
					</p>{/if}
				<p>
					{product.dosage_form.display} · {product.routes.map(prescriptionLabel).join(', ')} ·
					{medicationSource(product)}
					{product.code} · {product.version}
				</p>
				{#each product.ingredients as ingredient, index (index)}<p>
						{ingredient.display}: {ingredient.numerator_value}
						{ingredient.numerator_unit} / {ingredient.denominator_value}
						{ingredient.denominator_unit}
					</p>{/each}
				<p class="text-xs text-muted-foreground">
					Product strength is not the prescribed dose. This catalogue does not confirm local
					availability or registration.
				</p>
				{#if !product.is_active || !product.is_selectable}<p class="text-destructive">
						This product is no longer selectable. Choose another medication.
					</p>{:else if options.data && (!units.length || !routes.length)}<p
						class="text-destructive"
					>
						Its route or dose unit is not available for prescribing. Choose another medication.
					</p>{/if}
			</div>{/if}
		{#if options.isPending}<Skeleton class="h-16 w-full" />{:else if options.isError}<EmptyState
				compact
				kind="error"
				title="Couldn’t load prescribing options"
				description={parseError(options.error)}
				onAction={() => {
					void options.refetch();
				}}
			/>{/if}
		<div class="grid gap-4 sm:grid-cols-2">
			<FormField {form} name="dose_value"
				><InputField label="Dose" inputmode="decimal" bind:value={$data.dose_value} /></FormField
			><FormField {form} name="dose_unit"
				><SelectField
					type="single"
					label="Dose unit"
					placeholder="Choose unit"
					selectables={units}
					bind:value={$data.dose_unit}
				/></FormField
			>
		</div>
		<FormField {form} name="route"
			><SelectField
				type="single"
				label="Route"
				placeholder="Choose route"
				selectables={routes}
				bind:value={$data.route}
			/></FormField
		>
		{#if options.data}<ScheduleFields
				{form}
				options={options.data.data}
				timezone={context.timezone}
				inpatient={context.inpatient}
				disabled={locked}
			/>{/if}
		<FormField {form} name="patient_instructions"
			><TextareaField
				label="Patient instructions"
				rows={3}
				maxlength={1000}
				description={$data.route === 'intravenous'
					? 'Write how to give it. Cariva does not work out an infusion rate.'
					: undefined}
				bind:value={$data.patient_instructions}
			/></FormField
		>
		<FormField {form} name="notes"
			><TextareaField
				label="Additional notes (optional)"
				rows={3}
				maxlength={2000}
				bind:value={$data.notes}
			/></FormField
		>
	</fieldset>
</form>
