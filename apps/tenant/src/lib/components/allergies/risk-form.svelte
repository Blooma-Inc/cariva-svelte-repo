<script lang="ts">
	import { untrack } from 'svelte';
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { allergyLabel } from '$lib/utils/allergies';
	import DateField from './date-field.svelte';
	let {
		item,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		item?: AllergyItem;
		locked: boolean;
		onSave: (
			payload: Omit<CreateAllergy, 'expected_list_revision'>,
			reason: string
		) => Promise<void>;
		onCancel: () => void;
		onDirty: (dirty: boolean) => void;
	} = $props();
	const initialItem = untrack(() => item);
	const categories = ['medication', 'food', 'environment', 'biologic'] as const;
	const clinical = ['active', 'inactive', 'resolved'] as const;
	const verification = ['unconfirmed', 'presumed', 'confirmed', 'refuted'] as const;
	const criticality = ['low', 'high', 'unable-to-assess'] as const;
	const options = (values: readonly string[]) =>
		values.map((value) => ({ value, label: allergyLabel(value), enable: true }));
	const date = z.union([z.literal(''), z.iso.date()]);
	const schema = z
		.object({
			substance: z.string().trim().min(1, 'Enter the substance.').max(200),
			category: z.enum(categories),
			clinical_status: z.enum(clinical),
			verification_status: z.enum(verification),
			criticality: z.enum(criticality),
			mechanism: z.enum(['', 'allergy', 'intolerance']),
			onset_date: date,
			onset_text: z.string().trim().max(200),
			last_occurrence: date,
			information_source: z.string().trim().max(200),
			notes: z.string().trim().max(4000),
			reason: z.string().trim().max(1000),
			reactions: z
				.array(
					z.object({
						key: z.string(),
						uid: z.string().optional(),
						manifestations: z
							.string()
							.trim()
							.min(1, 'Describe the reaction.')
							.refine(
								(v) => v.split('\n').filter((v) => v.trim()).length <= 10,
								'Use at most ten manifestations.'
							)
							.refine(
								(v) => v.split('\n').every((v) => v.trim().length <= 200),
								'Each manifestation must be at most 200 characters.'
							),
						severity: z.enum(['', 'mild', 'moderate', 'severe']),
						occurred_on: date,
						description: z.string().trim().max(4000)
					})
				)
				.max(20)
		})
		.superRefine((value, ctx) => {
			if (value.onset_date && value.onset_text)
				ctx.addIssue({
					code: 'custom',
					path: ['onset_text'],
					message: 'Use an exact date or approximate onset, not both.'
				});
			if (
				initialItem &&
				(value.clinical_status !== initialItem.clinical_status ||
					value.verification_status !== initialItem.verification_status) &&
				!value.reason
			)
				ctx.addIssue({
					code: 'custom',
					path: ['reason'],
					message: 'Explain the status or verification change.'
				});
		});
	const initial: z.infer<typeof schema> = {
		substance: initialItem?.substance ?? '',
		category: (initialItem?.category ?? '') as CreateAllergy['category'],
		clinical_status: (initialItem?.clinical_status ?? '') as CreateAllergy['clinical_status'],
		verification_status: (initialItem?.verification_status ??
			'') as CreateAllergy['verification_status'],
		criticality: (initialItem?.criticality ?? '') as CreateAllergy['criticality'],
		mechanism: initialItem?.mechanism ?? '',
		onset_date: initialItem?.onset_date ?? '',
		onset_text: initialItem?.onset_text ?? '',
		last_occurrence: initialItem?.last_occurrence ?? '',
		information_source: initialItem?.information_source ?? '',
		notes: initialItem?.notes ?? '',
		reason: '',
		reactions: (initialItem?.reactions ?? []).map((r) => ({
			key: r.uid ?? crypto.randomUUID(),
			...(r.uid ? { uid: r.uid } : {}),
			manifestations: r.manifestations.join('\n'),
			severity: r.severity ?? '',
			occurred_on: r.occurred_on ?? '',
			description: r.description ?? ''
		}))
	};
	const baseline = JSON.stringify(initial);
	const form = superForm(initial, {
		SPA: true,
		dataType: 'json',
		resetForm: false,
		validators: zod4Client(schema),
		onUpdated: async ({ form: next }) => {
			if (!next.valid || locked) return;
			const {
				reason,
				reactions,
				mechanism,
				onset_date,
				onset_text,
				last_occurrence,
				information_source,
				notes,
				...fields
			} = next.data;
			await onSave(
				{
					...fields,
					mechanism: mechanism || null,
					onset_date: onset_date || null,
					onset_text: onset_text || null,
					last_occurrence: last_occurrence || null,
					information_source: information_source || null,
					notes: notes || null,
					reactions: reactions.map((r) => ({
						...(r.uid ? { uid: r.uid } : {}),
						manifestations: r.manifestations
							.split('\n')
							.map((v) => v.trim())
							.filter(Boolean),
						severity: r.severity || null,
						occurred_on: r.occurred_on || null,
						description: r.description || null
					}))
				},
				reason
			);
		}
	});
	const { form: data, enhance } = form;
	$effect(() => onDirty(JSON.stringify($data) !== baseline));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<p class="text-sm text-muted-foreground">
			Record one identified substance, product or class. Text entries do not provide automated
			prescribing alerts. Leave unknown dates and reaction details blank.
		</p>
		<fieldset disabled={locked} class="space-y-4">
			<FormField {form} name="substance"
				><InputField
					label="Substance, product or class"
					maxlength={200}
					bind:value={$data.substance}
					required
				/></FormField
			>
			<FormField {form} name="category"
				><SelectField
					type="single"
					label="Category"
					placeholder="Choose category"
					selectables={options(categories)}
					bind:value={$data.category}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="mechanism"
				><SelectField
					type="single"
					label="Mechanism"
					placeholder="Unknown"
					selectables={[
						{ value: '', label: 'Unknown', enable: true },
						...options(['allergy', 'intolerance'])
					]}
					bind:value={$data.mechanism}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="clinical_status"
				><SelectField
					type="single"
					label="Clinical status"
					placeholder="Choose status"
					selectables={options(clinical)}
					bind:value={$data.clinical_status}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="verification_status"
				><SelectField
					type="single"
					label="Verification"
					placeholder="Choose verification"
					selectables={options(verification)}
					bind:value={$data.verification_status}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="criticality"
				><SelectField
					type="single"
					label="Potential future harm"
					placeholder="Choose assessment"
					description="This is separate from the severity of a past reaction."
					selectables={options(criticality)}
					bind:value={$data.criticality}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="onset_date"
				><DateField
					label="Onset date (optional)"
					bind:value={$data.onset_date}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="onset_text"
				><InputField
					label="Approximate onset (optional)"
					maxlength={200}
					bind:value={$data.onset_text}
				/></FormField
			>
			<FormField {form} name="last_occurrence"
				><DateField
					label="Last occurrence (optional)"
					bind:value={$data.last_occurrence}
					disabled={locked}
				/></FormField
			>
			<FormField {form} name="information_source"
				><InputField
					label="Information source (optional)"
					maxlength={200}
					bind:value={$data.information_source}
				/></FormField
			>
			<FormField {form} name="notes"
				><TextareaField
					label="Notes (optional)"
					rows={3}
					maxlength={4000}
					bind:value={$data.notes}
				/></FormField
			>
			<section class="space-y-3 rounded-xl border p-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3 class="text-sm font-semibold">Reported reactions (optional)</h3>
					<Button
						type="button"
						variant="outline"
						disabled={locked || $data.reactions.length >= 20}
						onclick={() =>
							$data.reactions.push({
								key: crypto.randomUUID(),
								manifestations: '',
								severity: '',
								occurred_on: '',
								description: ''
							})}>Add reaction</Button
					>
				</div>
				{#each $data.reactions as reaction, i (reaction.key)}<div
						class="space-y-4 rounded-lg border p-3"
					>
						<div class="flex justify-between gap-2">
							<h4 class="text-sm font-medium">Reaction {i + 1}</h4>
							<Button
								type="button"
								variant="destructive"
								disabled={locked}
								onclick={() => $data.reactions.splice(i, 1)}>Remove</Button
							>
						</div>
						<FormField {form} name={`reactions[${i}].manifestations`}
							><TextareaField
								label="Reaction manifestations"
								description="One symptom or manifestation per line, up to ten."
								rows={3}
								bind:value={reaction.manifestations}
							/></FormField
						>
						<FormField {form} name={`reactions[${i}].severity`}
							><SelectField
								type="single"
								label="Reaction severity (optional)"
								placeholder="Not recorded"
								selectables={[
									{ value: '', label: 'Not recorded', enable: true },
									...options(['mild', 'moderate', 'severe'])
								]}
								bind:value={reaction.severity}
								disabled={locked}
							/></FormField
						>
						<FormField {form} name={`reactions[${i}].occurred_on`}
							><DateField
								label="Reaction date (optional)"
								bind:value={reaction.occurred_on}
								disabled={locked}
							/></FormField
						>
						<FormField {form} name={`reactions[${i}].description`}
							><TextareaField
								label="Reaction description (optional)"
								rows={2}
								maxlength={4000}
								bind:value={reaction.description}
							/></FormField
						>
					</div>{/each}
			</section>
			{#if initialItem}<FormField {form} name="reason"
					><TextareaField
						label="Reason for change"
						description="Required when changing clinical status or verification."
						rows={3}
						maxlength={1000}
						bind:value={$data.reason}
					/></FormField
				>{/if}
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" onclick={onCancel}>Cancel</Button><Button
			type="submit"
			disabled={locked}>{initialItem ? 'Save changes' : 'Record risk'}</Button
		>
	</div>
</form>
