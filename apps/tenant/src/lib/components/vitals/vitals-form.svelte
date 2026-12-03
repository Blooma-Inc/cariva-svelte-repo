<script lang="ts">
	import { untrack } from 'svelte';
	import {
		now,
		toCalendarDateTime,
		toZoned,
		parseAbsolute,
		type CalendarDateTime
	} from '@internationalized/date';
	import { superForm, setError } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import {
		SearchableSelectField,
		type SearchableSelectOption
	} from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { DateTimeField } from '@cariva/ui/components/date-fields/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { useVitalsRead } from '$lib/hooks/vitals/use-vitals';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import {
		vitalFields,
		VitalsFormSchema,
		vitalsPayload,
		type VitalsForm
	} from '$lib/validators/vitals';
	import { parseError } from '$lib/utils/errorHandler';
	import type VitalsRecordingStore from '$lib/store/vitals/recording.svelte';
	let {
		context,
		mutation,
		onSave,
		onCancel
	}: {
		context: VitalsFormContext;
		mutation: VitalsRecordingStore;
		onSave: (payload?: RecordVitalsPayload) => Promise<void>;
		onCancel: () => void;
	} = $props();
	let measured = $state<CalendarDateTime | undefined>(
		untrack(() => toCalendarDateTime(now(context.timezone)))
	);
	const form = superForm(
		{
			measured_at: '',
			performer_uid: '',
			delayed_entry: false,
			specify_observer: false,
			...Object.fromEntries(vitalFields.map(({ key }) => [key, '']))
		} as VitalsForm,
		{
			SPA: true,
			validators: zod4Client(VitalsFormSchema),
			onSubmit: () => {
				if (!delayedEntry) $data.measured_at = new Date().toISOString();
			},
			onUpdated: async ({ form: next }) => {
				if (!next.valid || mutation.busy || mutation.pending || !mutation.allowed) return;
				const current = await eligibility.refetch();
				const bounds = current.data?.data;
				if (!current.isSuccess || !bounds?.can_record) return;
				const instant = Date.parse(next.data.measured_at);
				if (
					instant < Date.parse(bounds.earliest_measured_at) ||
					instant > Date.parse(bounds.latest_measured_at)
				) {
					setError(
						next,
						'measured_at',
						'Measurement time must be within this encounter and no later than five minutes from now.'
					);
					return;
				}
				if (next.data.performer_uid && selected?.value !== next.data.performer_uid) return;
				await onSave(vitalsPayload(next.data));
				if (!mutation.receipt) await eligibility.refetch();
			}
		}
	);
	const { form: data, errors, enhance } = form;
	const delayedEntry = $derived($data.delayed_entry);
	const specifyObserver = $derived($data.specify_observer);
	$effect(() => {
		let value = '';
		try {
			value = !delayedEntry
				? new Date().toISOString()
				: measured
					? toZoned(measured, context.timezone, 'reject').toDate().toISOString()
					: '';
		} catch {
			value = '';
		}
		untrack(() => {
			$data.measured_at = value;
		});
	});
	const eligibility = useVitalsRead(
		() => context,
		'eligibility',
		() => ({}),
		() => mutation.allowed
	);
	let search = $state('');
	let offset = $state(0);
	let selected = $state<SearchableSelectOption | null>(null);
	const debounced = useDebounce(() => search.trim());
	let loaded = $state<{ search: string; items: EncounterPersonSummary[]; total: number }>({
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
	const performers = useVitalsRead(
		() => context,
		'performers',
		() => ({ q: debounced.value || undefined, limit: 10, offset }),
		() => specifyObserver && mutation.allowed && eligibility.data?.data.can_record === true
	);
	$effect(() => {
		const response = performers.data;
		const fetching = performers.isFetching;
		const q = debounced.value;
		const page = offset;
		const request = response?.requestParams as { q?: string; offset?: number } | undefined;
		if (!response || fetching || request?.q !== (q || undefined) || request?.offset !== page)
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
	$effect(() => {
		if (!specifyObserver)
			untrack(() => {
				$data.performer_uid = '';
				selected = null;
			});
	});
	const candidates = $derived(loaded.search === debounced.value ? loaded.items : []);
	const locked = $derived(mutation.busy || !!mutation.pending || eligibility.isFetching);
	function localBound(value: string | undefined = undefined) {
		try {
			return value ? toCalendarDateTime(parseAbsolute(value, context.timezone)) : undefined;
		} catch {
			return undefined;
		}
	}
</script>

{#if mutation.pending && !mutation.busy}
	<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<div role="alert" class="space-y-3 rounded-xl border p-4 text-sm">
			<p>
				The save could not be confirmed. Retry this same entry to check the result without creating
				a duplicate.
			</p>
			<p class="text-muted-foreground">{mutation.error}</p>
		</div>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button variant="secondary" onclick={onCancel}>Close</Button>
		<Button
			onclick={() => {
				void onSave();
			}}>Retry save</Button
		>
	</div>
{:else if eligibility.isPending}
	<div
		class="grid min-h-0 flex-1 grid-cols-2 gap-4 overflow-y-auto p-4 sm:p-6"
		aria-label="Loading recording form"
	>
		<Skeleton class="col-span-2 h-10 w-full" />
		{#each vitalFields as field (field.key)}<Skeleton class="h-16 w-full" />{/each}
	</div>
{:else if eligibility.isError}
	<EmptyState
		class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
		compact
		kind="error"
		title="Couldn’t check recording access"
		description={parseError(eligibility.error)}
		onAction={() => {
			void eligibility.refetch();
		}}
	/>
{:else if !eligibility.data?.data.can_record}
	<EmptyState
		class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
		compact
		title="Recording unavailable"
		description={eligibility.data?.data.reason ??
			'New vitals can only be recorded while the encounter is in progress.'}
	/>
{:else}
	<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
		<fieldset
			disabled={locked}
			class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
		>
			<p class="text-sm text-muted-foreground">
				Enter the measurements taken during this encounter. Leave unmeasured fields empty. Times use {context.timezone}.
			</p>
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				{#each vitalFields as field (field.key)}<FormField {form} name={field.key}
						><InputField
							label={`${field.label} (${field.unit}, optional)`}
							type="text"
							inputmode="decimal"
							bind:value={$data[field.key]}
						/></FormField
					>{/each}
			</div>
			<div class="space-y-4 border-t pt-4">
				<FormField {form} name="delayed_entry"
					><CheckField
						label="Enter an earlier measurement time"
						bind:checked={$data.delayed_entry}
					/></FormField
				>
				{#if delayedEntry}
					<FormField {form} name="measured_at"
						><DateTimeField
							label="Measurement time"
							bind:value={measured}
							internal
							required
							error={$errors.measured_at?.join(' ')}
							minValue={localBound(eligibility.data.data.earliest_measured_at)}
							maxValue={localBound(eligibility.data.data.latest_measured_at)}
						/></FormField
					>
				{:else}
					<p class="text-xs text-muted-foreground">Measurement time will be set when you save.</p>
					{#if $errors.measured_at}<p role="alert" class="text-sm text-destructive">
							{$errors.measured_at.join(' ')}
						</p>{/if}
				{/if}
				<FormField {form} name="specify_observer"
					><CheckField
						label="Specify who took the measurements"
						bind:checked={$data.specify_observer}
					/></FormField
				>
				{#if specifyObserver}
					<FormField {form} name="performer_uid">
						<SearchableSelectField
							label="Observed by (optional)"
							placeholder="Select observer"
							filterMode="remote"
							bind:value={$data.performer_uid}
							{search}
							onSearchChange={(v) => (search = v)}
							selectedOption={selected}
							onSelectionChange={(v) => (selected = v)}
							options={candidates.map((p) => ({ value: p.uid, label: p.display_name }))}
							isLoading={performers.isPending && !candidates.length && !search.trim()}
							isSearching={search.trim() !== debounced.value ||
								(performers.isFetching && offset === 0)}
							isLoadingMore={performers.isFetching && offset > 0}
							error={performers.isError ? parseError(performers.error) : ''}
							onRetry={() => {
								void performers.refetch();
							}}
							hasMore={candidates.length > 0 && offset + 10 < loaded.total}
							onLoadMore={() => {
								if (!performers.isFetching) offset += 10;
							}}
							labels={{ empty: 'No eligible observers.', noResults: 'No matching observers.' }}
						/>
					</FormField>
				{/if}
			</div>
			{#if mutation.error}<p role="alert" class="text-sm text-destructive">{mutation.error}</p>{/if}
		</fieldset>
		<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
			<Button type="button" variant="secondary" disabled={mutation.busy} onclick={onCancel}
				>Cancel</Button
			><Button type="submit" isLoading={mutation.busy} disabled={locked}>Save vitals</Button>
		</div>
	</form>
{/if}

{#if !(mutation.pending && !mutation.busy) && (eligibility.isPending || eligibility.isError || !eligibility.data?.data.can_record)}
	<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
		<Button variant="secondary" onclick={onCancel}>Close</Button>
	</div>
{/if}
