<script lang="ts">
	import { tick, untrack, onMount } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import Plus from '@lucide/svelte/icons/plus';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { useAllergies } from '$lib/hooks/allergies/use-allergies';
	import { AllergyCheckSchema, maxPrescriptionLines } from '$lib/validators/prescriptions';
	import { parseError } from '$lib/utils/errorHandler';
	import PatientAllergies from '$lib/components/allergies/patient-allergies.svelte';
	import { assessmentLabels } from '$lib/utils/allergies';
	import PrescriptionLineForm from './prescription-line-form.svelte';
	import PrescriptionLines from './prescription-lines.svelte';
	let {
		context,
		prescribing,
		receivedAt,
		refreshing,
		locked,
		problem,
		onRefresh,
		onSave,
		onCancel,
		onDirty
	}: {
		context: PrescriptionContext;
		prescribing: PrescribingContext;
		receivedAt: number;
		refreshing: boolean;
		locked: boolean;
		problem: PrescriptionLineProblem | null;
		onRefresh: () => void;
		onSave: (payload: PrescriptionBatchPayload) => Promise<void>;
		onCancel: () => void;
		onDirty: (value: boolean) => void;
	} = $props();
	const lineForm = 'prescription-line-form',
		saveForm = 'prescription-save-form';
	let entries = $state<PrescriptionEntry[]>([]);
	let problems = $state<Record<string, string>>({});
	let editing = $state<string | null>('new');
	let lineReady = $state(false),
		lineDirty = $state(false);
	let heading = $state<HTMLHeadingElement | null>(null);
	const edited = $derived(entries.find((entry) => entry.id === editing));
	const busy = $derived(locked || refreshing);
	const form = superForm(
		{ allergy_acknowledged: false },
		{
			id: 'prescription-allergy-check',
			SPA: true,
			resetForm: false,
			validators: zod4Client(AllergyCheckSchema),
			onUpdated: async ({ form: next }) => {
				if (!next.valid || !canSave || !prescribing.allergy_read_token) return;
				await onSave({
					allergy_list_revision: prescribing.allergy_summary.list_revision,
					allergy_read_token: prescribing.allergy_read_token,
					allergy_acknowledged: true,
					items: $state.snapshot(entries).map((entry) => entry.line)
				});
			}
		}
	);
	const { form: data, enhance } = form;
	const allergy = useAllergies(
		() => context,
		() => ({ limit: 1, offset: 0 }),
		() => !locked
	);
	let now = $state(Date.now());
	onMount(() => {
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const expired = $derived(now >= receivedAt + (prescribing.token_valid_for_seconds ?? 900) * 1000);
	const allergyStates = $derived({
		error: allergy.error,
		fetching: allergy.isFetching,
		pending: allergy.isPending,
		data: allergy.data
	});
	let fullAllergyRead = $state<{ ready: boolean; revision: number | null }>({
		ready: false,
		revision: null
	});
	const allergyCurrent = $derived(
		fullAllergyRead.ready &&
			fullAllergyRead.revision === prescribing.allergy_summary.list_revision &&
			!!allergyStates.data &&
			!allergyStates.error &&
			!allergyStates.fetching &&
			allergyStates.data.data.summary.list_revision === prescribing.allergy_summary.list_revision
	);
	const stale = $derived(
		expired || (!allergyCurrent && !allergyStates.pending && !allergyStates.fetching)
	);
	const canSave = $derived(
		!busy &&
			!expired &&
			prescribing.eligibility.can_create &&
			!!prescribing.allergy_read_token &&
			allergyCurrent &&
			entries.length > 0 &&
			!Object.keys(problems).length
	);
	let baseline = '';
	$effect(() => {
		const signature = `${receivedAt}:${prescribing.allergy_read_token}:${allergyCurrent}:${expired}`;
		untrack(() => {
			if (baseline !== signature) {
				baseline = signature;
				$data.allergy_acknowledged = false;
			}
		});
	});
	$effect(() => {
		if (!problem) return;
		const { index, message } = problem;
		untrack(() => {
			if (index !== null && entries[index]) problems = { [entries[index].id]: message };
			void tick().then(() => heading?.focus());
		});
	});
	$effect(() => onDirty(!!entries.length || lineDirty || $data.allergy_acknowledged));
	async function show(next: string | null) {
		editing = next;
		lineDirty = false;
		lineReady = false;
		await tick();
		heading?.focus();
	}
	function clearProblem(id: string) {
		problems = Object.fromEntries(Object.entries(problems).filter(([key]) => key !== id));
	}
	function add(entry: PrescriptionEntry) {
		entries = entries.some((item) => item.id === entry.id)
			? entries.map((item) => (item.id === entry.id ? entry : item))
			: [...entries, entry];
		clearProblem(entry.id);
		void show(null);
	}
	function remove(id: string) {
		entries = entries.filter((entry) => entry.id !== id);
		clearProblem(id);
		void show(entries.length ? null : 'new');
	}
</script>

<div class="flex min-h-0 flex-1 flex-col overflow-hidden">
	<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
		<section class="space-y-3 rounded-xl border p-4" aria-label="Allergy review for prescribing">
			<h3 class="font-semibold">Allergies and intolerances</h3>
			<p class="text-sm">{assessmentLabels[prescribing.allergy_summary.assessment_state]}</p>
			<p class="text-xs text-muted-foreground">
				Review the full list and reaction details below. Acknowledgement does not certify medication
				safety or create an allergy review.
			</p>
			<PatientAllergies
				scope={context}
				timezone={context.timezone}
				onReadState={(state) => {
					if (state.ready !== fullAllergyRead.ready || state.revision !== fullAllergyRead.revision)
						fullAllergyRead = state;
				}}
			/>
			{#if allergyStates.pending}<Skeleton
					class="h-6 w-full"
				/>{:else if allergyStates.error}<EmptyState
					compact
					kind="error"
					title="Couldn’t verify the allergy list"
					description={parseError(allergyStates.error)}
					onAction={() => {
						void allergy.refetch();
					}}
				/>{/if}
			{#if stale}<p role="alert" class="text-sm">
					The allergy context expired or changed. Refresh and review before acknowledging again.{entries.length
						? ' Your list is kept.'
						: ''}
				</p>
				<Button type="button" variant="secondary" disabled={busy} onclick={onRefresh}
					>Refresh allergy context</Button
				>{/if}
			<form id={saveForm} use:enhance>
				<FormField {form} name="allergy_acknowledged"
					><CheckField
						label="I have reviewed the displayed allergy information."
						disabled={busy || expired || !allergyCurrent}
						bind:checked={$data.allergy_acknowledged}
					/></FormField
				>
			</form>
		</section>
		{#if editing}
			<h3 bind:this={heading} tabindex="-1" class="font-semibold outline-none">
				{edited
					? 'Edit medication'
					: entries.length
						? `Medication ${entries.length + 1}`
						: 'Medication'}
			</h3>
			{#key editing}<PrescriptionLineForm
					id={lineForm}
					{context}
					entry={edited}
					locked={busy}
					bind:ready={lineReady}
					onAdd={add}
					onDirty={(value) => (lineDirty = value)}
				/>{/key}
		{:else}
			<section class="space-y-3" aria-labelledby="prescription-lines-heading">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h3
						bind:this={heading}
						id="prescription-lines-heading"
						tabindex="-1"
						class="font-semibold outline-none"
					>
						Review {entries.length === 1 ? 'prescription' : `${entries.length} prescriptions`}
					</h3>
					{#if entries.length < maxPrescriptionLines}<Button
							type="button"
							variant="secondary"
							size="sm"
							disabled={busy}
							onclick={() => void show('new')}><Plus />Add another medication</Button
						>{/if}
				</div>
				<PrescriptionLines
					{entries}
					{problems}
					timezone={context.timezone}
					disabled={busy}
					onEdit={(id) => void show(id)}
					onRemove={remove}
				/>
				{#if entries.length >= maxPrescriptionLines}<p class="text-xs text-muted-foreground">
						You can save {maxPrescriptionLines} medications at a time.
					</p>{/if}
				{#if stale}<p class="text-sm">Refresh the allergy check above before saving.</p>{/if}
				<p class="text-xs text-muted-foreground">
					Saving creates {entries.length === 1 ? 'an order' : 'these orders together'}. It does not
					record dispensing or actual medication use.
				</p>
			</section>
		{/if}
	</div>
	<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
		{#if editing && entries.length}<Button
				type="button"
				variant="secondary"
				disabled={locked}
				onclick={() => void show(null)}>{lineDirty ? 'Discard and go back' : 'Back to list'}</Button
			>{:else}<Button type="button" variant="secondary" disabled={locked} onclick={onCancel}
				>Cancel</Button
			>{/if}
		{#if editing}<Button type="submit" form={lineForm} disabled={busy || !lineReady}
				>{edited ? 'Update medication' : 'Add to list'}</Button
			>{:else}<Button type="submit" form={saveForm} disabled={!canSave}
				>Save {entries.length === 1 ? 'prescription' : `${entries.length} prescriptions`}</Button
			>{/if}
	</div>
</div>
