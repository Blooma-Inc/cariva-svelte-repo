<script lang="ts">
	import { untrack } from 'svelte';
	import type { SuperForm } from 'sveltekit-superforms';
	import type { AppointmentFormData } from '$lib/validators/appointments';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { appointments } from '$lib/hooks/appointments/fetch-key-factory';
	import { stores } from '$lib/store/index.svelte';
	import { canBookAppointments } from '$lib/utils/appointment-booking';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		form,
		branchUid,
		label = $bindable(''),
		loading = $bindable(false)
	}: {
		form: SuperForm<AppointmentFormData>;
		branchUid: string;
		label: string;
		loading?: boolean;
	} = $props();
	const { form: data } = untrack(() => form);
	const search = useDebounce(() => $data.patient_search.trim());
	const query = useSelectPages<LinkedTenantPatientItem>(
		() =>
			appointments.options(
				stores.AppStore.currentTenant.uid ?? '',
				branchUid,
				'patients',
				search.value
			),
		() => canBookAppointments(stores, branchUid)
	);
	const options = $derived(
		query.data?.pages
			.flatMap((page) => page.data)
			.map((item) => ({
				value: item.patient_uid,
				label: `${item.patient.first_name} ${item.patient.last_name} · ${item.patient_no}`
			})) ?? []
	);
	const searching = $derived(loading && !query.isFetchingNextPage);
	$effect(() => {
		loading = query.isFetching || $data.patient_search.trim() !== search.value;
	});
</script>

<FormField {form} name="patient_uid">
	<SearchableSelectField
		label="Patient"
		placeholder="Select a patient"
		filterMode="remote"
		{options}
		bind:value={$data.patient_uid}
		selectedOption={$data.patient_uid && label ? { value: $data.patient_uid, label } : null}
		onSelectionChange={(option) => (label = option.label)}
		search={$data.patient_search}
		onSearchChange={(value) => {
			$data.patient_search = value;
		}}
		isLoading={query.isPending && !$data.patient_search.trim()}
		isSearching={searching}
		isLoadingMore={query.isFetchingNextPage}
		hasMore={!!query.hasNextPage}
		onLoadMore={() => {
			void query.fetchNextPage();
		}}
		error={query.isError ? parseError(query.error) : ''}
		onRetry={() => {
			if (query.isFetchNextPageError) void query.fetchNextPage();
			else void query.refetch();
		}}
		labels={{
			empty: 'No registered patients available.',
			noResults: 'No matching patients. Try another name or patient number.'
		}}
	/>
</FormField>
