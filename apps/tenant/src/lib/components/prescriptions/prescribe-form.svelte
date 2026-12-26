<script lang="ts">
	import { untrack, onMount } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import {
		useMedicationCatalogue,
		useMedicationOptions,
		useMedication
	} from '$lib/hooks/prescriptions/use-prescriptions';
	import { useAllergies } from '$lib/hooks/allergies/use-allergies';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import {
		PrescribeSchema,
		prescribingRoutes,
		prescribingUnits
	} from '$lib/validators/prescriptions';
	import { medicationName, medicationSource, prescriptionLabel } from '$lib/utils/prescriptions';
	import {
		describePrescription,
		emptyPrescriptionDraft,
		prescriptionDraftSchema,
		prescriptionLine
	} from '$lib/utils/prescription-schedule';
	import { parseError } from '$lib/utils/errorHandler';
	import PatientAllergies from '$lib/components/allergies/patient-allergies.svelte';
	import ScheduleFields from './schedule-fields.svelte';
	import { assessmentLabels } from '$lib/utils/allergies';
	let {
		context,
		prescribing,
		receivedAt,
		refreshing,
		locked,
		onRefresh,
		onSave,
		onCancel,
		onDirty
	}: {
		context: PrescriptionContext;
		prescribing: PrescribingContext;
		receivedAt: number;
		refreshing: boolean;
		locked: boolean;
		onRefresh: () => void;
		onSave: (payload: PrescriptionPayload) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const initial = structuredClone(emptyPrescriptionDraft);
	let review = $state<PrescriptionPayload | null>(null);
	let formError = $state('');
	const form = superForm(structuredClone(emptyPrescriptionDraft), {
		SPA: true,
		resetForm: false,
		dataType: 'json',
		validators: zod4Client(
			untrack(() => prescriptionDraftSchema(context.timezone, context.inpatient))
		),
		onUpdated: ({ form: next }) => {
			if (!next.valid || disabled || !product) return;
			const parsed = PrescribeSchema.safeParse({
				...prescriptionLine(next.data, product, context.timezone),
				allergy_list_revision: prescribing.allergy_summary.list_revision,
				allergy_read_token: prescribing.allergy_read_token,
				allergy_acknowledged: next.data.allergy_acknowledged
			});
			if (!parsed.success) {
				formError = parsed.error.issues.map((i) => i.message).join(' ');
				return;
			}
			formError = '';
			review = parsed.data;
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
	const allergy = useAllergies(
		() => context,
		() => ({ limit: 1, offset: 0 }),
		() => !locked
	);
	const product = $derived(
		medication.data?.data.uid === $data.medication_uid ? medication.data.data : undefined
	);
	let selected = $state<{ value: string; label: string } | null>(null);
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
	let now = $state(Date.now());
	onMount(() => {
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const expired = $derived(now >= receivedAt + (prescribing.token_valid_for_seconds ?? 900) * 1000);
	const allergyStates = $derived({
		error: allergy.error,
		fetching: allergy.isFetching,
		pending: allergy.isPending,
		data: allergy.data
	});
	let fullAllergyRead = $state<{ ready: boolean; revision: number | null }>({
		ready: false,
		revision: null
	});
	const allergyCurrent = $derived(
		fullAllergyRead.ready &&
			fullAllergyRead.revision === prescribing.allergy_summary.list_revision &&
			!!allergyStates.data &&
			!allergyStates.error &&
			!allergyStates.fetching &&
			allergyStates.data.data.summary.list_revision === prescribing.allergy_summary.list_revision
	);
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
	const disabled = $derived(
		locked ||
			refreshing ||
			expired ||
			!prescribing.eligibility.can_create ||
			!prescribing.allergy_read_token ||
			!allergyCurrent ||
			!product?.is_active ||
			!product.is_selectable ||
			!units.length ||
			!routes.length ||
			medication.isFetching ||
			medication.isError ||
			!options.data ||
			options.isError ||
			options.isFetching
	);
	let baseline = '';
	$effect(() => {
		const signature = `${receivedAt}:${prescribing.allergy_read_token}:${allergyCurrent}:${expired}`;
		untrack(() => {
			if (baseline !== signature) {
				baseline = signature;
				$data.allergy_acknowledged = false;
				review = null;
			}
		});
	});
	$effect(() => onDirty(JSON.stringify($data) !== JSON.stringify(initial)));
	async function confirm() {
		if (
			disabled ||
			!review ||
			!$data.allergy_acknowledged ||
			review.allergy_read_token !== prescribing.allergy_read_token
		)
			return;
		await onSave($state.snapshot(review));
	}
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
		{#if formError}<p role="alert" class="text-sm text-destructive">{formError}</p>{/if}
		<section class="space-y-3 rounded-xl border p-4" aria-label="Allergy review for prescribing">
			<h3 class="font-semibold">Allergies and intolerances</h3>
			<p class="text-sm">{assessmentLabels[prescribing.allergy_summary.assessment_state]}</p>
			<p class="text-xs text-muted-foreground">
				Review the full list and reaction details below. Acknowledgement does not certify medication
				safety or create an allergy review.
			</p>
			<PatientAllergies
				scope={context}
				timezone={context.timezone}
				onReadState={(state) => {
					if (state.ready !== fullAllergyRead.ready || state.revision !== fullAllergyRead.revision)
						fullAllergyRead = state;
				}}
			/>
			{#if allergyStates.pending}<Skeleton
					class="h-6 w-full"
				/>{:else if allergyStates.error}<EmptyState
					compact
					kind="error"
					title="Couldn’t verify the allergy list"
					description={parseError(allergyStates.error)}
					onAction={() => {
						void allergy.refetch();
					}}
				/>{/if}
			{#if expired || (!allergyCurrent && !allergyStates.pending && !allergyStates.fetching)}<p
					role="alert"
					class="text-sm"
				>
					The allergy context expired or changed. Refresh and review before acknowledging again.
				</p>
				<Button
					type="button"
					variant="secondary"
					disabled={locked || refreshing}
					onclick={onRefresh}>Refresh allergy context</Button
				>{/if}
			<FormField {form} name="allergy_acknowledged"
				><CheckField
					label="I have reviewed the displayed allergy information."
					disabled={locked || refreshing || expired || !allergyCurrent}
					bind:checked={$data.allergy_acknowledged}
				/></FormField
			>
		</section>
		{#if review}
			<section class="space-y-3 rounded-xl border p-4" aria-label="Review prescription">
				<h3 class="font-semibold">Review prescription</h3>
				<p class="font-medium break-words">{name}</p>
				<p class="text-sm break-words">{describePrescription(review, context.timezone)}</p>
				<p class="text-sm whitespace-pre-wrap">
					Patient instructions: {review.patient_instructions}
				</p>
				{#if review.notes}<p class="text-sm whitespace-pre-wrap">
						Additional notes: {review.notes}
					</p>{/if}
				<p class="text-xs text-muted-foreground">
					Saving creates an order. It does not record dispensing or actual medication use.
				</p>
			</section>
		{:else}
			<fieldset disabled={locked || refreshing} class="min-w-0 space-y-4">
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
						isSearching={search.trim() !== debounced.value ||
							(catalogue.isFetching && offset === 0)}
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
						><InputField
							label="Dose"
							inputmode="decimal"
							bind:value={$data.dose_value}
						/></FormField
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
						disabled={locked || refreshing}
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
		{/if}
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button
			type="button"
			variant="secondary"
			disabled={locked}
			onclick={review ? () => (review = null) : onCancel}>{review ? 'Back' : 'Cancel'}</Button
		>
		{#if review}<Button type="button" {disabled} onclick={confirm}>Save prescription</Button
			>{:else}<Button type="submit" {disabled}>Review prescription</Button>{/if}
	</div>
</form>
