<script lang="ts">
	import { untrack, onMount, onDestroy } from 'svelte';
	import StatusBadge from './status-badge.svelte';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import { z } from 'zod';
	import { useQueryClient } from '@tanstack/svelte-query';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { Badge } from '@cariva/ui/components/ui/badge/index.js';
	import { FormField } from '@cariva/ui/components/ui/form/index.js';
	import { CheckField } from '@cariva/ui/components/form-inputs/check-field/index.js';
	import { TextareaField } from '@cariva/ui/components/form-inputs/textarea-field/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import {
		Table,
		TableHeader,
		TableBody,
		TableHead,
		TableRow,
		TableCell
	} from '@cariva/ui/components/ui/table/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import ReviewStore from '$lib/store/identity-corrections/index.svelte';
	import {
		correctionSession,
		canReadCorrections,
		canDecideCorrection,
		identityText
	} from '$lib/utils/identity-corrections';
	import { corrections } from '$lib/hooks/identity-corrections/fetch-key-factory';
	import { useFetchPatient } from '$lib/hooks/patients/use-fetch-patient';
	import { isEstimated, patientBirthDate, patientDate } from '$lib/utils/patient-profile';
	const context = untrack(() => $state.snapshot(stores.AppStore.identityCorrectionModal));
	const session = untrack(() => correctionSession(stores));
	const review = new ReviewStore(stores, session, context.patient_uid, context.request_uid);
	const client = useQueryClient();
	const patient = useFetchPatient(() =>
		review.record?.changes && 'date_of_birth' in review.record.changes
			? review.record.patient_uid
			: ''
	);
	const allowed = $derived(
		!!session && session === correctionSession(stores) && canReadCorrections(stores)
	);
	let action = $state<CorrectionAction | null>(null);
	let reveal = $state(false);
	const form = superForm(
		{ reason: '', acknowledged: false },
		{
			SPA: true,
			resetForm: false,
			validators: zod4Client(
				z.object({
					reason: z.string().trim().min(10, 'Give a reason of at least 10 characters.').max(2000),
					acknowledged: z.literal(true, {
						error: 'Acknowledge the possible patient matches before approving.'
					})
				})
			),
			onUpdate: async ({ form }) => {
				if (!form.valid || !action || !allowed || !review.record) return;
				const result = await review.decide(
					action,
					form.data.reason,
					review.record.demographic_candidate_uids ?? []
				);
				if (result) {
					toast.success(
						action === 'approve'
							? 'Patient identity corrected.'
							: action === 'reject'
								? 'Correction request rejected.'
								: 'Correction request cancelled.'
					);
					close();
					await client.invalidateQueries({
						queryKey: corrections.root(session)
					});
				}
			}
		}
	);
	const { form: values, enhance } = form;
	function choose(value: CorrectionAction) {
		action = value;
		$values.acknowledged =
			value !== 'approve' || !review.record?.demographic_candidate_uids?.length;
	}
	function close() {
		if (!review.busy)
			stores.AppStore.toggleModals({ name: AppModals.IDENTITY_CORRECTION_MODAL, open: false });
	}
	async function reload() {
		action = null;
		reveal = false;
		$values.reason = '';
		await review.load();
	}
	onMount(() => {
		void review.load();
	});
	onDestroy(() => review.dispose());
	$effect(() => {
		if (!allowed) review.dispose();
	});
	function currentValue(key: string, value: unknown) {
		if (key !== 'date_of_birth') return display(key, value);
		const person = patient.data?.patient;
		if (!person) return patient.isError ? 'Not available' : 'Checking…';
		return isEstimated(person) && person.date_of_birth === value
			? patientBirthDate(person)
			: display(key, value);
	}
	function display(key: string, value: unknown) {
		if (key === 'date_of_birth' && typeof value === 'string') return patientDate(value);
		return key === 'nin' && !reveal && value ? '•••••••••••' : identityText(value);
	}
</script>

<SheetModal isOpen={stores.AppStore.isOpen.IDENTITY_CORRECTION_MODAL} closeModal={close}>
	<SheetContent
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
		onInteractOutside={(event) => {
			if (review.busy) event.preventDefault();
		}}
		onEscapeKeydown={(event) => {
			if (review.busy) event.preventDefault();
		}}
	>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>Identity correction request</SheetTitle><SheetDescription
				>Review the proposed identity changes and verification details.</SheetDescription
			></SheetHeader
		>
		{#if !allowed}<EmptyState
				compact
				title="Correction access restricted"
				description="Your session or correction request access changed."
			/>
		{:else if review.loading}<div aria-label="Loading correction request" class="space-y-4">
				<Skeleton class="h-6 w-40" /><Skeleton class="h-48 w-full" /><Skeleton
					class="h-24 w-full"
				/>
			</div>
		{:else if review.record}
			<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
				<div class="flex flex-wrap items-center gap-2">
					<StatusBadge status={review.record.status} />{#if review.record.stale}<Badge
							variant="destructive">Identity changed since submission</Badge
						>{/if}
					<p class="text-xs break-all text-muted-foreground">
						Patient: {review.record.patient_uid}
					</p>
				</div>
				<div class="overflow-x-auto rounded-lg border">
					<Table
						><TableHeader
							><TableRow
								><TableHead>Field</TableHead><TableHead>Current</TableHead><TableHead
									>Proposed</TableHead
								></TableRow
							></TableHeader
						><TableBody
							>{#each Object.entries(review.record.changes ?? {}) as [key, value] (key)}<TableRow
									><TableCell class="capitalize">{key.replaceAll('_', ' ')}</TableCell><TableCell
										>{currentValue(key, review.record.current_identity?.[key])}</TableCell
									><TableCell>{display(key, value)}</TableCell></TableRow
								>{/each}</TableBody
						></Table
					>
				</div>

				<dl class="space-y-4 text-sm">
					{#each [{ label: 'Reason', value: review.record.reason }, { label: 'Verification', value: review.record.verification_method?.replaceAll('_', ' ') }, { label: 'Verification reference', value: review.record.verification_reference }, { label: 'Decision reason', value: review.record.decision_reason }] as item (item.label)}<div
						>
							<dt class="text-muted-foreground">{item.label}</dt>
							<dd class="mt-1 break-words whitespace-pre-wrap">{identityText(item.value)}</dd>
						</div>{/each}
				</dl>
				{#if review.record.demographic_review_ambiguous}<p
						class="rounded-lg border bg-muted p-3 text-sm"
					>
						Possible matching patient records require review before approval.
					</p>{/if}
				{#if review.record.demographic_candidate_uids?.length}<section class="space-y-2">
						<h2 class="text-sm font-semibold">Possible matching patient records</h2>
						<ul class="space-y-1 text-xs">
							{#each review.record.demographic_candidate_uids as uid (uid)}<li class="break-all">
									{uid}
								</li>{/each}
						</ul>
					</section>{/if}
				<p class="text-xs text-muted-foreground">
					Submitted at identity revision {review.record.base_revision}. Current identity revision: {review
						.record.current_identity_revision}.
				</p>
				{#if action}<form id="correction-decision" method="POST" use:enhance class="space-y-4">
						<fieldset disabled={review.busy || review.conflict} class="space-y-4">
							<FormField {form} name="reason"
								><TextareaField label="Decision reason" bind:value={$values.reason} /></FormField
							>{#if action === 'approve' && review.record.demographic_candidate_uids?.length}<FormField
									{form}
									name="acknowledged"
									><CheckField
										label="I reviewed every possible patient match listed above."
										bind:checked={$values.acknowledged}
									/></FormField
								>{/if}
						</fieldset>
					</form>{/if}
			</div>
			{#if review.error}<div role="alert" class="space-y-2 text-sm text-destructive">
					<p>{review.error}</p>
					{#if review.conflict}<Button
							variant="secondary"
							onclick={() => {
								void reload();
							}}>Reload request</Button
						>{/if}
				</div>{/if}
			<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
				{#if action}<Button
						variant="secondary"
						disabled={review.busy}
						onclick={() => {
							action = null;
						}}>Back</Button
					><Button
						form="correction-decision"
						type="submit"
						variant={action === 'approve' ? 'default' : 'destructive'}
						disabled={review.busy ||
							review.conflict ||
							!canDecideCorrection(stores, review.record, action)}
						>{review.busy
							? 'Saving…'
							: action === 'approve'
								? 'Approve correction'
								: action === 'reject'
									? 'Reject request'
									: 'Cancel request'}</Button
					>{:else}<Button variant="secondary" onclick={close}>Close</Button
					>{#if canDecideCorrection(stores, review.record, 'cancel')}<Button
							variant="destructive"
							onclick={() => choose('cancel')}>Cancel request</Button
						>{/if}{/if}
			</div>
		{:else}<EmptyState
				compact
				kind="error"
				title="Unable to load correction request"
				description={review.error}
				onAction={() => {
					void reload();
				}}
			/>{/if}
	</SheetContent>
</SheetModal>
