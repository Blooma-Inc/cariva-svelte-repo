<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { NoteReasonSchema } from '$lib/validators/clinical-notes';
	let {
		action,
		locked,
		onConfirm,
		onCancel
	}: {
		action: 'finalize' | 'discard';
		locked: boolean;
		onConfirm: (reason?: string) => Promise<void>;
		onCancel: () => void;
	} = $props();
	const form = superForm(
		{ reason: '' },
		{
			SPA: true,
			validators: zod4Client(NoteReasonSchema),
			onUpdated: async ({ form: next }) => {
				if (next.valid && !locked) await onConfirm(next.data.reason);
			}
		}
	);
	const { form: data, enhance } = form;
</script>

<div class="space-y-4 rounded-xl border p-4">
	<h3 class="text-base font-semibold">
		{action === 'finalize' ? 'Finalize note' : 'Discard draft'}
	</h3>
	<p class="text-sm text-muted-foreground">
		{action === 'finalize'
			? 'Confirm that the saved note is complete and accurate. Its text will become read-only.'
			: 'This draft will leave the active notes list. Its content and history will be retained.'}
	</p>
	{#if action === 'discard'}
		<form use:enhance class="space-y-4">
			<fieldset disabled={locked}>
				<FormField {form} name="reason"
					><TextareaField
						label="Reason for discarding"
						rows={3}
						maxlength={1000}
						bind:value={$data.reason}
					/></FormField
				>
			</fieldset>
			<div class="flex justify-end gap-2">
				<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}
					>Cancel</Button
				><Button type="submit" variant="destructive" isLoading={locked}>Discard draft</Button>
			</div>
		</form>
	{:else}
		<div class="flex justify-end gap-2">
			<Button variant="secondary" disabled={locked} onclick={onCancel}>Cancel</Button><Button
				isLoading={locked}
				onclick={() => {
					void onConfirm();
				}}>Finalize note</Button
			>
		</div>
	{/if}
</div>
