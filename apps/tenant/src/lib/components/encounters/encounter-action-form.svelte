<script lang="ts">
	import { untrack } from 'svelte';
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import {
		SearchableSelectField,
		type SearchableSelectOption
	} from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { stores } from '$lib/store/index.svelte';
	import { encounterActionLabels } from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		branchUid,
		action,
		onSubmit,
		onCancel
	}: {
		branchUid: string;
		action: EncounterAction;
		onSubmit: (practitioner?: string) => Promise<void>;
		onCancel: () => void;
	} = $props();
	const schema = untrack(() =>
		z.object({
			practitioner:
				action === 'assign_practitioner' ? z.uuid('Select a practitioner.') : z.string(),
			search: z.string()
		})
	);
	const form = superForm(
		{ practitioner: '', search: '' },
		{
			SPA: true,
			validators: zod4Client(schema),
			onUpdated: async ({ form: next }) => {
				if (
					next.valid &&
					!stores.EncounterStore.actionLoading &&
					(action !== 'assign_practitioner' ||
						selectedPractitioner?.value === next.data.practitioner)
				)
					await onSubmit(next.data.practitioner || undefined);
			}
		}
	);
	const { form: data, enhance } = form;
	const search = useDebounce(() => $data.search.trim());
	let offset = $state(0);
	let selectedPractitioner = $state<SearchableSelectOption | null>(null);
	let loaded = $state<{ search: string; items: EncounterPersonSummary[]; total: number }>({
		search: '',
		total: 0,
		items: []
	});
	$effect(() => {
		const query = search.value;
		untrack(() => {
			offset = 0;
			loaded = { search: query, items: [], total: 0 };
		});
	});
	const options = useEncounterRead<EncounterPersonSummary[]>(
		() => branchUid,
		'practitioners',
		() => ({ q: search.value || undefined, limit: 10, offset }),
		() => '',
		() => action === 'assign_practitioner'
	);
	$effect(() => {
		const response = options.data;
		const fetching = options.isFetching;
		const query = search.value;
		const page = offset;
		const request = response?.requestParams as { q?: string; offset?: number } | undefined;
		if (
			!response ||
			!request ||
			fetching ||
			request.q !== (query || undefined) ||
			request.offset !== page
		)
			return;
		untrack(() => {
			const previous = page > 0 && loaded.search === query ? loaded.items : [];
			loaded = {
				search: query,
				total: response.meta.total,
				items: [
					...new Map([...previous, ...response.data].map((item) => [item.uid, item])).values()
				]
			};
		});
	});
	const candidates = $derived(loaded.search === search.value ? loaded.items : []);
	const searching = $derived(
		$data.search.trim() !== search.value || (options.isFetching && offset === 0)
	);
	const saving = $derived(stores.EncounterStore.actionLoading);
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<fieldset
		disabled={saving}
		class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
	>
		<h3 class="font-medium">{encounterActionLabels[action]}</h3>
		{#if action === 'assign_practitioner'}
			<p class="text-sm text-muted-foreground">
				Choose an active practitioner assigned to this branch.
			</p>
			<FormField {form} name="practitioner">
				<SearchableSelectField
					label="Practitioner"
					placeholder="Select practitioner"
					filterMode="remote"
					bind:value={$data.practitioner}
					search={$data.search}
					onSearchChange={(next) => {
						$data.search = next;
					}}
					selectedOption={selectedPractitioner}
					onSelectionChange={(option) => (selectedPractitioner = option)}
					options={candidates.map((p) => ({ value: p.uid, label: p.display_name }))}
					isLoading={options.isPending && !candidates.length && !$data.search.trim()}
					isSearching={searching}
					isLoadingMore={options.isFetching && offset > 0}
					error={options.isError ? parseError(options.error) : ''}
					onRetry={() => {
						void options.refetch();
					}}
					hasMore={candidates.length > 0 &&
						(offset + 10 < loaded.total || (options.isFetching && offset > 0))}
					onLoadMore={() => {
						if (!options.isFetching) offset += 10;
					}}
					disabled={saving}
					labels={{ empty: 'No eligible practitioners.', noResults: 'No matching practitioners.' }}
				/>
			</FormField>
		{:else}<p class="text-sm text-muted-foreground">
				{action === 'complete'
					? 'Confirm this encounter is complete. The visit will be closed.'
					: 'Confirm this encounter began but could not be completed. The visit will be closed as discontinued.'}
			</p>{/if}
	</fieldset>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={saving} onclick={onCancel}>Cancel</Button
		><Button
			type="submit"
			variant={action === 'discontinue' ? 'destructive' : 'default'}
			isLoading={saving}
			disabled={saving ||
				(action === 'assign_practitioner' &&
					(!selectedPractitioner || selectedPractitioner.value !== $data.practitioner))}
			>{encounterActionLabels[action]}</Button
		>
	</div>
</form>
