<script lang="ts">
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { canChooseAttending } from '$lib/utils/admissions';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		scope,
		label,
		disabled,
		value = $bindable('')
	}: { scope: AdmissionScope; label: string; disabled: boolean; value: string } = $props();
	let search = $state('');
	const debounced = useDebounce(() => search.trim());
	const doctors = useSelectPages<EncounterPersonSummary>(
		() =>
			encounters.workspace(scope.tenantUid, scope.branchUid, 'practitioners', {
				q: debounced.value || undefined,
				limit: 10,
				offset: 0
			}),
		() => canChooseAttending(stores, scope)
	);
</script>

<SearchableSelectField
	{label}
	placeholder="Select a doctor"
	filterMode="remote"
	{disabled}
	bind:value
	options={(doctors.data?.pages.flatMap((page) => page.data) ?? []).map((person) => ({
		value: person.uid,
		label: person.display_name
	}))}
	{search}
	onSearchChange={(next) => (search = next)}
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
/>
