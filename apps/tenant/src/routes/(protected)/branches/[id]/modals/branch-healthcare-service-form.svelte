<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { canAccessBranchServices } from '$lib/utils/branch-service-access';
	import {
		branchServiceDefaults,
		branchServiceChanges,
		branchServiceFormSchema,
		branchServicePayload
	} from '$lib/validators/service-availability';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { healthcareServices } from '$lib/hooks/healthcare-services/fetch-key-factory';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import AvailabilityFields from '$lib/components/scheduling/availability-fields.svelte';
	import { parseError } from '$lib/utils/errorHandler';

	let {
		service,
		onSuccess,
		branchUid,
		timezone,
		branchIsActive
	}: {
		service?: BranchHealthcareServiceItem;
		branchUid: string;
		timezone: string;
		branchIsActive: boolean;
		onSuccess: () => void;
	} = $props();
	const { BranchHealthcareServiceStore: serviceStore, PermissionStore } = stores;
	const canWrite = $derived(
		canAccessBranchServices(stores, branchUid) &&
			canAccessBranchServices(
				stores,
				branchUid,
				service
					? PERMISSIONS.BRANCH_HEALTHCARE_SERVICES_UPDATE
					: PERMISSIONS.BRANCH_HEALTHCARE_SERVICES_CREATE
			) &&
			(Boolean(service) ||
				(branchIsActive && PermissionStore.can(PERMISSIONS.HEALTHCARE_SERVICES_READ)))
	);
	const initial = untrack(() => branchServiceDefaults(service, timezone));
	const form = superForm(initial, {
		SPA: true,
		dataType: 'json',
		resetForm: false,
		validators: zod4Client(branchServiceFormSchema(untrack(() => timezone))),
		onUpdated: async ({ form: updated }) => {
			if (!updated.valid || !canWrite) return;
			const payload = branchServicePayload(updated.data, timezone);
			const changes = service
				? branchServiceChanges(branchServicePayload(initial, timezone), payload)
				: payload;
			if (!Object.keys(changes).length) return;
			await serviceStore.save(
				branchUid,
				service?.healthcare_service_uid ?? updated.data.service_uid,
				!service,
				changes,
				onSuccess
			);
		}
	});
	const { form: data, enhance, reset } = form;
	const changed = $derived(JSON.stringify($data) !== JSON.stringify(initial));
	let search = $state('');
	const debounced = useDebounce(() => search.trim());
	const catalog = useSelectPages<HealthcareServiceItem>(
		() =>
			healthcareServices.list(stores.AppStore.currentTenant.uid ?? '', {
				limit: 10,
				offset: 0,
				is_active: true,
				q: debounced.value || undefined
			}),
		() => !service && canWrite
	);
	const options = $derived(
		catalog.data?.pages
			.flatMap((page) => page.data)
			.map((item) => ({ value: item.uid, label: item.name, disabled: !item.is_active })) ?? []
	);
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<fieldset disabled={serviceStore.loading || !canWrite} class="flex min-w-0 flex-col gap-4">
			{#if service}<p class="font-medium">{service.name}</p>{/if}
			{#if !service}
				<FormField {form} name="service_uid"
					><SearchableSelectField
						label="Service"
						placeholder="Select a catalogue service"
						bind:value={$data.service_uid}
						{options}
						filterMode="remote"
						{search}
						onSearchChange={(next) => (search = next)}
						isLoading={catalog.isPending && !search.trim()}
						isSearching={search.trim() !== debounced.value ||
							(catalog.isFetching && !catalog.isFetchingNextPage)}
						isLoadingMore={catalog.isFetchingNextPage}
						hasMore={!!catalog.hasNextPage}
						onLoadMore={() => {
							void catalog.fetchNextPage();
						}}
						error={catalog.isError ? parseError(catalog.error) : ''}
						onRetry={() => {
							if (catalog.isFetchNextPageError) void catalog.fetchNextPage();
							else void catalog.refetch();
						}}
						labels={{
							empty: 'No active catalogue services available.',
							noResults: 'No matching catalogue services.'
						}}
						description="Choose an active tenant service. A service can only be assigned once to this branch."
					/></FormField
				>
			{/if}
			<FormField {form} name="is_active"
				><CheckField
					label="Active at this branch"
					disabled={(!branchIsActive || (service && !service.catalog_is_active)) &&
						!$data.is_active}
					bind:checked={$data.is_active}
				/></FormField
			>
			<AvailabilityFields {form} {timezone} />
		</fieldset>
		{#if !canWrite}<p role="alert">
				You do not have permission to configure services for this branch, or the branch is inactive.
			</p>{/if}
		{#if serviceStore.error}<p role="alert" class="text-sm text-destructive">
				{serviceStore.error}
			</p>{/if}
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button
			type="button"
			variant="outline"
			disabled={serviceStore.loading || !changed}
			onclick={() => {
				reset({ data: structuredClone(initial) });
				serviceStore.error = '';
			}}>Reset changes</Button
		>
		<Button
			type="submit"
			isLoading={serviceStore.loading}
			disabled={!canWrite ||
				serviceStore.loading ||
				(Boolean(service) && !changed) ||
				(!service && (!$data.service_uid || catalog.isFetching))}
			>{service ? 'Save configuration' : 'Assign service'}</Button
		>
	</div>
</form>
