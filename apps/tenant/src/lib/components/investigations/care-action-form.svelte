<script lang="ts">
	import { untrack } from 'svelte';
	import { z } from 'zod';
	import {
		parseAbsolute,
		toCalendarDateTime,
		type CalendarDateTime
	} from '@internationalized/date';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField, FormFieldErrors } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { SearchableSelectField } from '@cariva/ui/components/form-inputs/searchable-select-field/index.js';
	import { RadioField } from '@cariva/ui/components/form-inputs/radio-field/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { DateTimeField } from '@cariva/ui/components/date-fields/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { noteActor } from '$lib/utils/clinical-notes';
	import { canActOnInvestigationCare, investigationCareLabels } from '$lib/utils/investigations';
	import { useSelectPages } from '$lib/hooks/app/use-select-pages';
	import { useDebounce } from '$lib/hooks/app/use-debounce.svelte';
	import { investigations } from '$lib/hooks/investigations/fetch-key-factory';
	import {
		investigationResultDraft,
		investigationResultPayload
	} from '$lib/utils/investigation-results';
	import { absenceReasons, interpretations } from '$lib/validators/investigation-care';
	import { parseError } from '$lib/utils/errorHandler';
	let {
		context,
		action,
		order,
		report,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		context: InvestigationCareContext;
		action: InvestigationCareAction;
		order: InvestigationOrderItem;
		report?: InvestigationReportItem;
		locked: boolean;
		onSave: (payload: InvestigationCareAttempt['payload']) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const original = untrack(() => report);
	const editing = untrack(() => action === 'draft_update');
	const resultsMode = untrack(() => action === 'draft_create' || editing);
	const timezone = untrack(() => order.source_branch_timezone);
	const initialTime = untrack(() =>
		editing && original
			? toCalendarDateTime(parseAbsolute(original.content.performed_at, timezone))
			: undefined
	);
	let time = $state<CalendarDateTime | undefined>(initialTime);
	let timeIncomplete = $state(false);
	let localError = $state('');
	const initial = untrack(() => ({
		reason: '',
		specimen: '',
		kind: 'unable_to_perform',
		confirmed: false,
		collected_by: '',
		collector_uid: '',
		attested: false,
		laboratory: editing ? (original?.content.performing_laboratory ?? '') : '',
		conclusion: editing ? (original?.content.conclusion ?? '') : '',
		interpretation: String(
			editing ? (original?.content.interpretation ?? 'not_assessed') : 'not_assessed'
		),
		results: order.test.definition.components.map((definition) =>
			investigationResultDraft(
				definition,
				editing
					? original?.components.find((item) => item.definition.code === definition.code)?.result
					: undefined
			)
		)
	}));
	const rowSchema = z.object({
		value: z.string().max(2000),
		unit: z.string(),
		comparator: z.string(),
		absent: z.string(),
		interpretation: z.string(),
		range: z.string(),
		low: z.string().max(100),
		high: z.string().max(100),
		text: z.string().max(2000),
		applicability: z.string().max(2000),
		method: z.string().max(200)
	});
	const schema = z
		.object({
			reason: z.string().trim().max(2000),
			specimen: z.string(),
			kind: z.string(),
			confirmed: z.boolean(),
			collected_by: z.string(),
			collector_uid: z.string(),
			attested: z.boolean(),
			laboratory: z.string().trim().max(200),
			conclusion: z.string().trim().max(2000),
			interpretation: z.string(),
			results: z.array(rowSchema).max(100)
		})
		.superRefine((value, ctx) => {
			if (action !== 'collect' && !value.confirmed)
				ctx.addIssue({ code: 'custom', path: ['confirmed'], message: 'Confirm this action.' });
			if (['not_performed', 'report_correct', 'report_withdraw'].includes(action) && !value.reason)
				ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Enter a reason.' });
			if (resultsMode && !value.laboratory)
				ctx.addIssue({
					code: 'custom',
					path: ['laboratory'],
					message: 'Enter the performing laboratory.'
				});
			if (resultsMode && !value.attested)
				ctx.addIssue({ code: 'custom', path: ['attested'], message: 'Confirm the source branch.' });
			if (action === 'collect' && !value.specimen)
				ctx.addIssue({ code: 'custom', path: ['specimen'], message: 'Select the specimen type.' });
			if (action === 'collect' && !value.collected_by)
				ctx.addIssue({
					code: 'custom',
					path: ['collected_by'],
					message: 'Choose who collected the specimen.'
				});
			if (action === 'collect' && value.collected_by === 'someone_else' && !value.collector_uid)
				ctx.addIssue({
					code: 'custom',
					path: ['collector_uid'],
					message: 'Select the staff member who collected it.'
				});
		});
	const form = superForm(initial, {
		SPA: true,
		resetForm: false,
		validators: zod4Client(schema),
		onUpdated: async ({ form: next }) => {
			if (!next.valid || locked) return;
			localError = '';
			try {
				const revision = {
					expected_order_revision: order.revision,
					expected_report_revision: report?.revision ?? 0
				};
				if (resultsMode) {
					if (!time || timeIncomplete) throw new Error('Enter the complete performance time.');
					const content: InvestigationReportContentInput = {
						specimen_uid: order.specimen?.uid ?? null,
						performed_at: time.toDate(timezone).toISOString(),
						performer_uid: editing && original ? original.content.performer_uid : noteActor(stores),
						performer_attested: true,
						performed_in_source_branch: true,
						performing_laboratory: next.data.laboratory,
						conclusion: next.data.conclusion || null,
						interpretation: next.data
							.interpretation as InvestigationReportContentInput['interpretation'],
						components: order.test.definition.components.flatMap((definition, index) => {
							const result = investigationResultPayload(definition, next.data.results[index]);
							return result ? [result] : [];
						})
					};
					await onSave(
						editing
							? { ...revision, content }
							: { expected_order_revision: order.revision, content }
					);
				} else if (action === 'collect') {
					if (!time || timeIncomplete) throw new Error('Enter the complete collection time.');
					await onSave({
						expected_revision: order.revision,
						specimen_type: next.data.specimen,
						collected_at: time.toDate(timezone).toISOString(),
						...(next.data.collected_by === 'someone_else'
							? { collected_by_self: false, collector_uid: next.data.collector_uid }
							: { collected_by_self: true }),
						notes: next.data.reason || null
					});
				} else if (action === 'accept') await onSave({ expected_revision: order.revision });
				else if (action === 'not_performed')
					await onSave({
						expected_revision: order.revision,
						reason: next.data.reason,
						kind: next.data.kind as 'unable_to_perform' | 'specimen_rejected'
					});
				else if (action === 'report_review')
					await onSave({ ...revision, follow_up_note: next.data.reason || null });
				else if (action === 'report_release') await onSave(revision);
				else await onSave({ ...revision, reason: next.data.reason });
			} catch (error) {
				localError = parseError(error);
			}
		}
	});
	const { form: data, enhance } = form;
	const otherCollector = $derived(action === 'collect' && $data.collected_by === 'someone_else');
	let search = $state('');
	const debounced = useDebounce(() => search.trim());
	const collectors = useSelectPages<EncounterPersonSummary>(
		() =>
			investigations.collectors(context, {
				q: debounced.value || undefined,
				limit: 10,
				offset: 0
			}),
		() => otherCollector && canActOnInvestigationCare(stores, context, order, 'collect')
	);
	const collectorOptions = $derived(
		(collectors.data?.pages.flatMap((page) => page.data) ?? [])
			.filter((person) => person.uid !== noteActor(stores))
			.map((person) => ({ value: person.uid, label: person.display_name }))
	);
	$effect(() => {
		if (!otherCollector) untrack(() => ($data.collector_uid = ''));
	});
	$effect(() =>
		onDirty(
			JSON.stringify($data) !== JSON.stringify(initial) ||
				time?.toString() !== initialTime?.toString() ||
				timeIncomplete
		)
	);
	const options = (values: readonly string[]) =>
		values.map((value) => ({
			value,
			label: value.replaceAll('_', ' ').replaceAll('-', ' '),
			enable: true
		}));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<h3 class="font-semibold">
			{investigationCareLabels[action]}{report ? ` · Version ${report.version}` : ''}
		</h3>
		{#if localError}<p role="alert" class="text-sm text-destructive">{localError}</p>{/if}
		<fieldset disabled={locked} class="space-y-4">
			{#if action === 'collect'}
				<FormField {form} name="specimen"
					><SelectField
						type="single"
						label="Specimen type"
						placeholder="Select specimen"
						selectables={(order.test.definition.specimen_types ?? []).map((item) => ({
							value: item.code,
							label: item.display,
							enable: true
						}))}
						bind:value={$data.specimen}
					/></FormField
				>
			{/if}
			{#if action === 'collect'}
				<FormField {form} name="collected_by">
					<p id="collected-by-heading" class="text-sm font-medium">Who collected this specimen?</p>
					<RadioField
						aria-labelledby="collected-by-heading"
						class="grid gap-2 text-sm sm:grid-cols-2 sm:gap-4"
						disabled={locked}
						items={[
							{ value: 'self', label: 'I collected it' },
							{ value: 'someone_else', label: 'Someone else collected it' }
						]}
						bind:value={$data.collected_by}
					/>
					<FormFieldErrors />
				</FormField>
				{#if otherCollector}<FormField {form} name="collector_uid"
						><SearchableSelectField
							label="Collected by"
							placeholder="Select staff member"
							filterMode="remote"
							disabled={locked}
							bind:value={$data.collector_uid}
							options={collectorOptions}
							{search}
							onSearchChange={(value) => (search = value)}
							isLoading={collectors.isPending && !search.trim()}
							isSearching={search.trim() !== debounced.value ||
								(collectors.isFetching && !collectors.isFetchingNextPage)}
							isLoadingMore={collectors.isFetchingNextPage}
							hasMore={!!collectors.hasNextPage}
							onLoadMore={() => {
								void collectors.fetchNextPage();
							}}
							error={collectors.isError ? parseError(collectors.error) : ''}
							onRetry={() => {
								if (collectors.isFetchNextPageError) void collectors.fetchNextPage();
								else void collectors.refetch();
							}}
							labels={{
								empty: 'No other staff are assigned to this branch.',
								noResults: 'No matching staff.'
							}}
							description="You will be recorded as the person who entered this."
						/></FormField
					>{/if}
			{/if}
			{#if action === 'collect' || resultsMode}<DateTimeField
					label={resultsMode ? 'Performance time' : 'Collection time'}
					bind:value={time}
					onEditStateChange={(state) => (timeIncomplete = state.incomplete)}
					internal
					required
				/>
				<p class="text-xs text-muted-foreground">
					Times use {timezone}. Recording time and attribution are retained separately.
				</p>{/if}
			{#if action === 'not_performed'}<FormField {form} name="kind"
					><SelectField
						type="single"
						label="Outcome"
						placeholder="Select outcome"
						selectables={[
							{ value: 'unable_to_perform', label: 'Unable to perform', enable: true },
							{ value: 'specimen_rejected', label: 'Specimen rejected', enable: !!order.specimen }
						]}
						bind:value={$data.kind}
					/></FormField
				>
				<p class="text-sm">
					Recollection requires a new linked replacement order. This does not record a normal or
					negative result.
				</p>{/if}
			{#if resultsMode}
				<FormField {form} name="laboratory"
					><InputField
						label="Performing laboratory"
						maxlength={200}
						bind:value={$data.laboratory}
					/></FormField
				>
				<p class="text-sm">
					Performer: {editing ? original?.performer.actor_name : 'You'}. {editing
						? 'The saved performer will be retained.'
						: 'This form records tests you performed yourself.'}
				</p>
				<FormField {form} name="attested"
					><CheckField
						label="I confirm this test was performed in the order’s source branch"
						bind:checked={$data.attested}
					/></FormField
				>
				{#each order.test.definition.components as definition, index (definition.code)}<section
						class="space-y-3 rounded-lg border p-3"
					>
						<h4 class="text-sm font-semibold">
							{definition.display}{definition.required ? ' · Required for release' : ' · Optional'}
						</h4>
						<FormField {form} name={`results[${index}].absent`}
							><SelectField
								type="single"
								label="Measurement state"
								placeholder="Select state"
								selectables={[
									{ value: '', label: 'Measured / not yet entered', enable: true },
									...options(absenceReasons)
								]}
								bind:value={$data.results[index].absent}
							/></FormField
						>
						{#if !$data.results[index].absent}<FormField {form} name={`results[${index}].value`}
								>{#if definition.value_type === 'coded'}<SelectField
										type="single"
										label="Result"
										placeholder="Select result"
										selectables={(definition.choices ?? []).map((item) => ({
											value: item.code,
											label: item.display,
											enable: true
										}))}
										bind:value={$data.results[index].value}
									/>{:else if definition.value_type === 'text'}<TextareaField
										label="Result"
										rows={3}
										maxlength={definition.text_max_length ?? 2000}
										bind:value={$data.results[index].value}
									/>{:else}<InputField
										label="Decimal result"
										inputmode="decimal"
										bind:value={$data.results[index].value}
									/>{/if}</FormField
							>{/if}
						{#if definition.value_type === 'quantity'}<FormField
								{form}
								name={`results[${index}].unit`}
								><SelectField
									type="single"
									label="Unit"
									placeholder="Select unit"
									selectables={(definition.quantity?.units ?? []).map((item, position) => ({
										value: String(position),
										label: item.display,
										enable: true
									}))}
									bind:value={$data.results[index].unit}
								/></FormField
							>
							<FormField {form} name={`results[${index}].comparator`}
								><SelectField
									type="single"
									label="Comparator"
									placeholder="Select comparator"
									selectables={[
										{ value: '', label: 'Exact value', enable: true },
										...options(definition.quantity?.comparators ?? [])
									]}
									bind:value={$data.results[index].comparator}
								/></FormField
							>{/if}
						<FormField {form} name={`results[${index}].interpretation`}
							><SelectField
								type="single"
								label="Reported interpretation"
								placeholder="Select interpretation"
								selectables={options(interpretations)}
								bind:value={$data.results[index].interpretation}
							/></FormField
						>
						<FormField {form} name={`results[${index}].range`}
							><SelectField
								type="single"
								label="Reference interval"
								placeholder="Select range state"
								selectables={options(['unavailable', 'provided'])}
								bind:value={$data.results[index].range}
							/></FormField
						>
						{#if $data.results[index].range === 'provided'}
							{#if definition.value_type === 'quantity'}<FormField
									{form}
									name={`results[${index}].low`}
									><InputField
										label="Reference low (optional)"
										inputmode="decimal"
										bind:value={$data.results[index].low}
									/></FormField
								><FormField {form} name={`results[${index}].high`}
									><InputField
										label="Reference high (optional)"
										inputmode="decimal"
										bind:value={$data.results[index].high}
									/></FormField
								>{/if}
							<FormField {form} name={`results[${index}].text`}
								><TextareaField
									label="Supplied reference text (optional)"
									maxlength={2000}
									bind:value={$data.results[index].text}
								/></FormField
							>
							<FormField {form} name={`results[${index}].applicability`}
								><TextareaField
									label="Range applicability (optional)"
									maxlength={2000}
									bind:value={$data.results[index].applicability}
								/></FormField
							>
							<FormField {form} name={`results[${index}].method`}
								><InputField
									label="Method (optional)"
									maxlength={200}
									bind:value={$data.results[index].method}
								/></FormField
							>
						{/if}
					</section>{/each}
				<FormField {form} name="interpretation"
					><SelectField
						type="single"
						label="Overall reported interpretation"
						placeholder="Select interpretation"
						selectables={options(interpretations)}
						bind:value={$data.interpretation}
					/></FormField
				>
				<FormField {form} name="conclusion"
					><TextareaField
						label="Conclusion (optional)"
						rows={3}
						maxlength={2000}
						bind:value={$data.conclusion}
					/></FormField
				>
				<p class="text-sm text-muted-foreground">
					Saving creates a private draft. Release is a separate action. No ranges or interpretations
					are inferred.
				</p>
			{:else if !['accept', 'report_release'].includes(action)}<FormField {form} name="reason"
					><TextareaField
						label={action === 'report_review'
							? 'Follow-up note (optional)'
							: action === 'collect'
								? 'Collection notes (optional)'
								: 'Reason'}
						rows={4}
						maxlength={2000}
						bind:value={$data.reason}
					/></FormField
				>{/if}
			{#if action === 'report_release'}<p class="text-sm">
					Release makes this report available to authorized clinical readers and completes the
					order. The released content cannot be edited directly.
				</p>{/if}
			{#if action === 'report_review'}<p class="text-sm">
					This acknowledges the exact current report version. It does not confirm treatment, patient
					contact or critical-result escalation.
				</p>{/if}
			{#if action !== 'collect'}<FormField {form} name="confirmed"
					><CheckField
						label={resultsMode
							? editing
								? 'I confirm the recorded performer and results'
								: 'I performed this test and confirm the recorded results'
							: `I confirm: ${investigationCareLabels[action].toLowerCase()}`}
						bind:checked={$data.confirmed}
					/></FormField
				>{/if}
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}>Back</Button
		><Button
			type="submit"
			disabled={locked}
			variant={action === 'report_withdraw' || action === 'not_performed'
				? 'destructive'
				: 'default'}>{resultsMode ? 'Save result draft' : investigationCareLabels[action]}</Button
		>
	</div>
</form>
