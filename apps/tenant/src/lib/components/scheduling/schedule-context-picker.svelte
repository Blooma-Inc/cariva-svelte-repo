<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { canAccessBranch } from '$lib/utils/branch-service-access';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { branchHealthcareServices } from '$lib/hooks/branch-healthcare-services/fetch-key-factory';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { parseError } from '$lib/utils/errorHandler';

	let {
		branchUid,
		value = $bindable<string | null>(null),
		disabled = false
	}: { branchUid: string; value?: string | null; disabled?: boolean } = $props();
	const filters = superForm(
		untrack(() => ({ kind: value === null ? 'general' : 'service', offering: value ?? '' })),
		{ SPA: true }
	);
	const { form: data } = filters;
	const canReadServices = $derived(
		canAccessBranch(stores, branchUid, PERMISSIONS.BRANCH_HEALTHCARE_SERVICES_READ)
	);
	let search = $state('');
	const debounced = useDebounce(() => search.trim());
	const query = useSelectPages<BranchHealthcareServiceItem>(
		() =>
			branchHealthcareServices.list(stores.AppStore.currentTenant.uid ?? '', branchUid, {
				limit: 10,
				offset: 0,
				is_active: true,
				q: debounced.value || undefined
			}),
		() => $data.kind === 'service' && canReadServices,
		(item) => item.branch_uid === branchUid
	);
	const options = $derived(
		query.data?.pages
			.flatMap((page) => page.data)
			.map((item) => ({
				value: item.uid,
				label: item.name,
				disabled: !item.is_active || !item.catalog_is_active
			})) ?? []
	);
	$effect(() => {
		value = $data.kind === 'general' ? null : canReadServices ? $data.offering : '';
	});
</script>

<div class="flex flex-col gap-3 rounded-xl border p-3">
	<FormField form={filters} name="kind"
		><SelectField
			type="single"
			label="Schedule applies to"
			placeholder="Select schedule type"
			bind:value={$data.kind}
			{disabled}
			selectables={[
				{ value: 'general', label: 'General working hours', enable: true },
				{ value: 'service', label: 'Specific service', enable: canReadServices }
			]}
		/></FormField
	>
	{#if $data.kind === 'service' && canReadServices}
		<FormField form={filters} name="offering"
			><SearchableSelectField
				label="Branch service"
				placeholder="Select a service"
				bind:value={$data.offering}
				{options}
				{disabled}
				filterMode="remote"
				{search}
				onSearchChange={(next) => (search = next)}
				isLoading={query.isPending && !search.trim()}
				isSearching={search.trim() !== debounced.value ||
					(query.isFetching && !query.isFetchingNextPage)}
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
					empty: 'No services available at this branch.',
					noResults: 'No matching branch services.'
				}}
			/></FormField
		>
	{/if}
	<p class="text-sm text-muted-foreground">
		General working hours are required for booking. A service-specific schedule narrows those hours.
		Each schedule is saved separately.
	</p>
</div>
