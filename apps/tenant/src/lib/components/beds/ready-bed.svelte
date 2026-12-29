<script lang="ts">
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { refreshAdmissionViews } from '$lib/hooks/admissions/refresh-admission-views';
	import { readyBed } from '$lib/requests/facility';
	import { admissionSession, canAccessAdmissions } from '$lib/utils/admissions';
	import { bedName } from '$lib/utils/beds';
	import { parseError } from '$lib/utils/errorHandler';
	import AdmissionSheet from '$lib/components/admissions/admission-sheet.svelte';
	import BedNotice from './bed-notice.svelte';
	import BedStateLabel from './bed-state.svelte';
	let {
		context,
		onClose
	}: { context: Extract<BedContext, { bed: BedItem }>; onClose: () => void } = $props();
	const client = useQueryClient();
	const name = $derived(bedName(context.bed.label));
	let busy = $state(false);
	let error = $state('');
	let changed = $state(false);
	const mutation = {
		get allowed() {
			return (
				context.session === admissionSession(stores) &&
				canAccessAdmissions(stores, context, 'ready')
			);
		},
		get busy() {
			return busy;
		},
		pending: null,
		get needsReload() {
			return changed;
		},
		get error() {
			return error;
		}
	};
	async function save() {
		if (busy || !mutation.allowed) return;
		busy = true;
		error = '';
		try {
			if (await readyBed(context.branchUid, context.bed.uid)) {
				toast.success(`${name} is ready.`);
				onClose();
			} else {
				changed = true;
				error = `${name} is now in maintenance.`;
			}
			await refreshAdmissionViews(client, context);
		} catch (failure) {
			error = parseError(failure);
		} finally {
			busy = false;
		}
	}
</script>

<AdmissionSheet
	isOpen={stores.AppStore.isOpen.BED_MODAL}
	title={name}
	description={`${context.bed.ward_name} · ${context.branchName}`}
	{mutation}
	dirty={false}
	onRetry={save}
	{onClose}
>
	{#snippet children(requestClose)}<div
			class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
		>
			{#if error}<BedNotice title="We could not confirm the change" detail={error} />{/if}
			<BedStateLabel state="cleaning" />
			{#if context.bed.status_note}<p class="break-words">{context.bed.status_note}</p>{/if}
			<p>When cleaning is finished, mark {name} as ready. It can then be given to a patient.</p>
		</div>
		<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
			<Button size="lg" variant="secondary" disabled={busy} onclick={requestClose}>Cancel</Button>
			<Button size="lg" isLoading={busy} disabled={busy} onclick={save}>Mark as ready</Button>
		</div>{/snippet}
</AdmissionSheet>
