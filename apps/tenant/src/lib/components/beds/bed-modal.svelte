<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { toast } from '@cariva/ui/components/toast/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useAdmission, useBedOccupant } from '$lib/hooks/admissions/use-admissions';
	import { refreshAdmissionViews } from '$lib/hooks/admissions/refresh-admission-views';
	import { useFetchFacilityOverview } from '$lib/hooks/facility/use-fetch-facility-overview';
	import { canReadEncounters } from '$lib/utils/encounter-workspace';
	import {
		admissionBed,
		admissionPatient,
		canActOnAdmission,
		canPlacePatient
	} from '$lib/utils/admissions';
	import { bedName } from '$lib/utils/beds';
	import { parseError } from '$lib/utils/errorHandler';
	import AdmissionEditorStore from '$lib/store/admissions/editor.svelte';
	import AdmissionSheet from '$lib/components/admissions/admission-sheet.svelte';
	import AssignPatientForm from './assign-patient-form.svelte';
	import BedDetails from './bed-details.svelte';
	import PlacePatientForm from './place-patient-form.svelte';
	import ReadyBed from './ready-bed.svelte';
	import ReleaseBedForm from './release-bed-form.svelte';
	const context = untrack(() => $state.snapshot(stores.AppStore.bedModal)!);
	const mutation = new AdmissionEditorStore(stores, context, 'read');
	const client = useQueryClient();
	let mode = $state<BedContext['mode'] | 'release'>(context.mode);
	let picked = $state.raw<AdmissionItem | null>('item' in context ? context.item : null);
	let dirty = $state(false);
	let body = $state<HTMLDivElement | null>(null);
	const bed = 'bed' in context ? context.bed : null;
	const occupant = useBedOccupant(
		() => context,
		() => bed ?? { uid: '', ward_uid: '' },
		() => mutation.allowed && !!bed && mode === 'view'
	);
	const detail = useAdmission(
		() => context,
		() => picked?.uid ?? '',
		() => mutation.allowed && (mode === 'place' || mode === 'release')
	);
	const item = $derived(detail.data ?? picked);
	const canReadWards = $derived(
		stores.PermissionStore.canAll([PERMISSIONS.WARDS_READ, PERMISSIONS.BEDS_READ])
	);
	const overview = useFetchFacilityOverview(
		() => context.branchUid,
		() => canReadWards && mode === 'place'
	);
	const usable = $derived(
		!!mutation.pending ||
			(!!item &&
				(mode === 'place'
					? canPlacePatient(stores, context, item)
					: !!item.current_bed && canActOnAdmission(stores, context, item, 'release_bed')))
	);
	const heading = $derived.by(() => {
		if (mode === 'view' && bed && 'branchName' in context)
			return { title: bedName(bed.label), detail: `${bed.ward_name} · ${context.branchName}` };
		if (mode === 'assign' && bed)
			return {
				title: 'Assign patient',
				detail: `${bed.ward_name} · ${bedName(bed.label)} · ${['BED_OCCUPIED', 'BED_UNAVAILABLE'].includes(mutation.code) ? 'Not available' : 'Available'}`
			};
		const patient = item ? admissionPatient(item) : 'Patient';
		if (mode === 'release')
			return {
				title: 'Release bed',
				detail: [patient, item && admissionBed(item)].filter(Boolean).join(' · ')
			};
		return item?.current_bed
			? { title: 'Transfer patient', detail: `${patient} · now in ${admissionBed(item)}` }
			: { title: 'Assign bed', detail: `${patient} · waiting for a bed` };
	});
	onDestroy(() => mutation.clear());
	function close() {
		stores.AppStore.toggleModals({ name: AppModals.BED_MODAL, open: false });
	}
	function openStay(admission: AdmissionItem) {
		if (!canReadEncounters(stores, context.branchUid)) return;
		close();
		stores.AppStore.toggleModals({
			name: AppModals.ENCOUNTER_DETAILS_MODAL,
			open: true,
			branch_uid: context.branchUid,
			encounter_uid: admission.encounter_uid
		});
	}
	async function change(next: 'place' | 'release', admission: AdmissionItem) {
		mutation.clear();
		dirty = false;
		picked = admission;
		mode = next;
		await tick();
		body?.focus();
	}
	async function submit(attempt: AdmissionAttempt | undefined = undefined) {
		const request = mutation.pending ?? attempt;
		const saved = await mutation.submit(attempt);
		if (saved) {
			const patient = admissionPatient(saved);
			toast.success(
				request?.operation === 'release'
					? `The bed for ${patient} was released.`
					: `${patient} is now in ${admissionBed(saved)}.`
			);
			close();
		}
		if (saved || mutation.error) await refreshAdmissionViews(client, context);
	}
	async function place(admission: AdmissionItem, bedUid: string, reason: string) {
		await submit({
			operation: 'bed',
			key: crypto.randomUUID(),
			item: $state.snapshot(admission),
			payload: {
				bed_uid: bedUid,
				expected_assignment_uid: admission.current_bed?.assignment_uid ?? null,
				...(reason ? { policy_override_reason: reason } : {})
			}
		});
	}
	async function release(admission: AdmissionItem, reason: string) {
		if (!admission.current_bed) return;
		await submit({
			operation: 'release',
			key: crypto.randomUUID(),
			item: $state.snapshot(admission),
			payload: { expected_assignment_uid: admission.current_bed.assignment_uid, reason }
		});
	}
</script>

{#if context.mode === 'ready'}<ReadyBed {context} onClose={close} />{:else}<AdmissionSheet
		isOpen={stores.AppStore.isOpen.BED_MODAL}
		title={heading.title}
		description={heading.detail}
		{mutation}
		{dirty}
		onRetry={() => {
			void submit();
		}}
		onClose={close}
	>
		{#snippet children(requestClose)}<div
				bind:this={body}
				tabindex="-1"
				class="flex min-h-0 flex-1 flex-col outline-none"
			>
				{#if mode === 'view' && bed}{@const patient = occupant.data ?? null}<BedDetails
						{bed}
						timezone={context.timezone}
						occupant={patient}
						loading={occupant.isPending}
						error={occupant.isError ? parseError(occupant.error) : ''}
						onRefresh={() => {
							void refreshAdmissionViews(client, context);
						}}
						onOpenStay={patient && canReadEncounters(stores, context.branchUid)
							? () => openStay(patient)
							: undefined}
						onTransfer={patient && canPlacePatient(stores, context, patient)
							? () => change('place', patient)
							: undefined}
						onRelease={patient && canActOnAdmission(stores, context, patient, 'release_bed')
							? () => change('release', patient)
							: undefined}
						onClose={close}
					/>
				{:else if mode === 'assign' && bed}<AssignPatientForm
						scope={context}
						timezone={context.timezone}
						{bed}
						{mutation}
						onSave={place}
						onOtherBed={canReadWards ? (admission) => change('place', admission) : undefined}
						onCancel={requestClose}
						onDirty={(value) => (dirty = value)}
					/>
				{:else if !item || !usable}<div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
						<EmptyState
							compact
							title={mode === 'release'
								? 'This bed cannot be released'
								: 'The bed cannot be changed'}
							description="The stay or your access changed. Close this form and check the latest details."
						/>
					</div>
					<div class="flex shrink-0 justify-end border-t p-4 sm:p-6">
						<Button size="lg" variant="secondary" onclick={close}>Close</Button>
					</div>
				{:else if mode === 'release'}<ReleaseBedForm
						{item}
						refreshing={detail.isFetching}
						{mutation}
						onSave={release}
						onCancel={requestClose}
						onDirty={(value) => (dirty = value)}
					/>
				{:else if overview.data}<PlacePatientForm
						branchUid={context.branchUid}
						{item}
						wards={overview.data.wards}
						startWard={bed?.ward_uid ?? ''}
						refreshing={detail.isFetching}
						{mutation}
						onSave={place}
						onCancel={requestClose}
						onDirty={(value) => (dirty = value)}
					/>
				{:else if overview.status === 'error'}<div
						class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
					>
						<EmptyState
							compact
							kind="error"
							title="Couldn’t load wards"
							description={parseError(overview.error)}
							onAction={() => overview.refetch()}
						/>
					</div>
				{:else}<div
						class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
						role="status"
						aria-label="Loading wards"
					>
						<Skeleton class="h-14 w-full sm:h-16" /><Skeleton class="h-5 w-32" />
						<div class="grid grid-cols-2 gap-2">
							<Skeleton class="h-11 w-full" /><Skeleton class="h-11 w-full" />
						</div>
					</div>{/if}
			</div>{/snippet}
	</AdmissionSheet>{/if}
