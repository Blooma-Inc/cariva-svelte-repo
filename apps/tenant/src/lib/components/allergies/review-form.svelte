<script lang="ts">
	import { z } from 'zod';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { SelectField } from '@cariva/ui/components/form-inputs/select-field/index.js';
	import { InputField } from '@cariva/ui/components/form-inputs/input-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import Records from './patient-allergies.svelte';
	import { assessmentLabels } from '$lib/utils/allergies';
	let {
		scope,
		summary,
		timezone,
		locked,
		onSave,
		onCancel,
		onDirty
	}: {
		scope: AllergyScope;
		summary: AllergySummary;
		timezone: string;
		locked: boolean;
		onSave: (payload: Omit<ReviewAllergies, 'expected_list_revision'>) => Promise<void>;
		onCancel: () => void;
		onDirty: (dirty: boolean) => void;
	} = $props();
	const schema = z.object({
		finding: z.enum(['allergies_recorded', 'no_known_allergies', 'unable_to_ascertain']),
		information_source: z.string().trim().max(200),
		notes: z.string().trim().max(4000)
	});
	const form = superForm(
		{ finding: '' as ReviewAllergies['finding'], information_source: '', notes: '' },
		{
			SPA: true,
			dataType: 'json',
			resetForm: false,
			validators: zod4Client(schema),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked)
					await onSave({
						...next.data,
						information_source: next.data.information_source || null,
						notes: next.data.notes || null
					});
			}
		}
	);
	const { form: data, enhance } = form;
	$effect(() => onDirty(Boolean($data.finding || $data.notes || $data.information_source)));
</script>

<form use:enhance class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<p class="text-sm">
			Review the full patient allergy list before recording this assessment. This does not resolve,
			refute or remove existing risks.
		</p>
		<p class="text-sm text-muted-foreground">
			{summary.active_risk_count} active risk{summary.active_risk_count === 1 ? '' : 's'} recorded across
			the organization.
		</p>
		<Records {scope} {timezone} />
		<fieldset disabled={locked} class="space-y-4">
			<FormField {form} name="finding"
				><SelectField
					type="single"
					label="Assessment"
					placeholder="Choose assessment"
					disabled={locked}
					selectables={(
						['allergies_recorded', 'no_known_allergies', 'unable_to_ascertain'] as const
					).map((value) => ({
						value,
						label: assessmentLabels[value],
						enable:
							value === 'allergies_recorded'
								? summary.active_risk_count > 0
								: value === 'no_known_allergies'
									? summary.active_risk_count === 0
									: true
					}))}
					bind:value={$data.finding}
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
					label="Review notes (optional)"
					maxlength={4000}
					rows={4}
					bind:value={$data.notes}
				/></FormField
			>
		</fieldset>
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		<Button type="button" variant="secondary" onclick={onCancel}>Cancel</Button><Button
			type="submit"
			disabled={locked}>Record review</Button
		>
	</div>
</form>
