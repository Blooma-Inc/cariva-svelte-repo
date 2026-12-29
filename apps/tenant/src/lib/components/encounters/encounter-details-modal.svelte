<script lang="ts">
	import { untrack } from 'svelte';
	import { useQueryClient } from '@tanstack/svelte-query';
	import SheetModal from '$lib/atoms/parent-modals/sheetModal.svelte';
	import {
		SheetContent,
		SheetHeader,
		SheetTitle,
		SheetDescription
	} from '@cariva/ui/components/ui/sheet/index.js';
	import { Tabs, TabsList, TabsTrigger, TabsContent } from '@cariva/ui/components/ui/tabs/index.js';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import { Skeleton } from '@cariva/ui/components/ui/skeleton/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useEncounterRead } from '$lib/hooks/encounters/use-encounter-workspace';
	import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
	import { useScrollActiveTab } from '$lib/hooks/app/use-scroll-into-view.svelte.js';
	import { appointments } from '$lib/hooks/appointments/fetch-key-factory';
	import {
		canReadEncounters,
		canPerformEncounter,
		encounterDate,
		encounterActionLabels
	} from '$lib/utils/encounter-workspace';
	import { parseError } from '$lib/utils/errorHandler';
	import Status from './encounter-status.svelte';
	import ActionForm from './encounter-action-form.svelte';
	import History from './encounter-history.svelte';
	import AllergySummary from '$lib/components/allergies/summary.svelte';
	import PatientAllergies from '$lib/components/allergies/patient-allergies.svelte';
	import { canReadAllergies, allergySession } from '$lib/utils/allergies';
	import PrescriptionsList from '$lib/components/prescriptions/prescriptions-list.svelte';
	import { canAccessPrescriptions, prescriptionSession } from '$lib/utils/prescriptions';
	import InvestigationsList from '$lib/components/investigations/orders-list.svelte';
	import { canAccessInvestigations, investigationSession } from '$lib/utils/investigations';
	import DiagnosesList from '$lib/components/diagnoses/diagnoses-list.svelte';
	import { canAccessDiagnoses, diagnosisSession } from '$lib/utils/diagnoses';
	import NotesList from '$lib/components/clinical-notes/notes-list.svelte';
	import { canAccessNotes, noteSession } from '$lib/utils/clinical-notes';
	import MedicationChart from '$lib/components/doses/medication-chart.svelte';
	import { canReadDoseRecords } from '$lib/utils/doses';
	import { useAdmissions } from '$lib/hooks/admissions/use-admissions';
	import { admissionSession, canAccessAdmissions, canActOnAdmission } from '$lib/utils/admissions';
	import VitalsList from '$lib/components/vitals/vitals-list.svelte';
	import { canAccessVitals, vitalsSession } from '$lib/utils/vitals';
	const { AppStore, EncounterStore } = stores;
	const context = untrack(() => $state.snapshot(AppStore.encounterDetailsModal));
	const tenant = untrack(() => AppStore.currentTenant.uid ?? '');
	const client = useQueryClient();
	const branch = useEncounterRead<EncounterBranchContext>(() => context.branch_uid, 'context');
	const detail = useEncounterRead<EncounterDetailItem>(
		() => context.branch_uid,
		'detail',
		() => ({}),
		() => context.encounter_uid
	);
	const record = $derived(detail.data?.data);
	const timezone = $derived(branch.data?.data.timezone ?? '');
	const vitalsScope = $derived({
		tenantUid: tenant,
		branchUid: context.branch_uid,
		encounterUid: context.encounter_uid,
		patientUid: record?.patient_uid ?? ''
	});
	const noteContext = $derived<ClinicalNoteContext>({
		...vitalsScope,
		linkUid: record?.patient_tenant_link_uid ?? '',
		patientName: record?.patient?.display_name ?? 'Patient',
		encounterNo: record?.encounter_no ?? '',
		timezone,
		session: noteSession(stores)
	});
	const prescriptionContext = $derived<PrescriptionContext>({
		...noteContext,
		session: prescriptionSession(stores),
		inpatient: record?.encounter_class === 'inpatient' || !!record?.part_of_encounter_uid,
		mode: 'create'
	});
	const investigationContext = $derived<InvestigationModalContext>({
		...noteContext,
		session: investigationSession(stores),
		mode: 'create'
	});
	const allergyContext = $derived({ ...noteContext, session: allergySession(stores) });
	const diagnosisContext = $derived<DiagnosisContext>({
		...noteContext,
		session: diagnosisSession(stores),
		mode: 'create'
	});
	const canSeeChart = $derived(
		prescriptionContext.inpatient &&
			!!timezone &&
			canReadDoseRecords(stores, { tenantUid: tenant, branchUid: context.branch_uid })
	);
	const canCreateDiagnosis = $derived(
		record?.status === 'in_progress' &&
			!!timezone &&
			canAccessDiagnoses(stores, diagnosisContext, 'create') &&
			canAccessDiagnoses(stores, diagnosisContext)
	);
	function createDiagnosis() {
		if (!canCreateDiagnosis) return;
		const next = { ...diagnosisContext };
		AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		AppStore.toggleModals({
			name: AppModals.DIAGNOSIS_MODAL,
			open: true,
			context: next
		});
	}
	const canCreateNote = $derived(
		record?.status === 'in_progress' && !!timezone && canAccessNotes(stores, noteContext, 'create')
	);
	function createNote() {
		if (!canCreateNote) return;
		AppStore.toggleModals({
			name: AppModals.CLINICAL_NOTE_MODAL,
			open: true,
			context: { ...noteContext }
		});
	}
	const canRecordVitals = $derived(
		record?.status === 'in_progress' && !!timezone && canAccessVitals(stores, vitalsScope, 'create')
	);
	function recordVitals() {
		if (!record || !canRecordVitals) return;
		if (canAccessVitals(stores, vitalsScope, 'read')) tab = 'vitals';
		AppStore.toggleModals({
			name: AppModals.VITALS_FORM_MODAL,
			open: true,
			context: {
				...vitalsScope,
				timezone,
				patientName: record.patient?.display_name ?? 'Patient',
				encounterNo: record.encounter_no,
				session: vitalsSession(stores)
			}
		});
	}
	const admissionScope = { tenantUid: tenant, branchUid: context.branch_uid };
	const canAdmit = $derived(
		record?.status === 'in_progress' &&
			record.encounter_class !== 'inpatient' &&
			!record.part_of_encounter_uid &&
			canAccessAdmissions(stores, admissionScope, 'admit')
	);
	const stays = useAdmissions(
		() => admissionScope,
		() => ({ patient_uid: record?.patient_uid, status: 'admitted', limit: 10, offset: 0 }),
		() =>
			record?.status === 'in_progress' &&
			record.encounter_class === 'inpatient' &&
			!record.part_of_encounter_uid &&
			canAccessAdmissions(stores, admissionScope, 'discharge')
	);
	const stay = $derived(
		stays.data?.data.find(
			(item) =>
				item.encounter_uid === record?.uid &&
				canActOnAdmission(stores, admissionScope, item, 'discharge')
		)
	);
	function admit() {
		if (!record || !canAdmit) return;
		const next = {
			...admissionScope,
			patientUid: record.patient_uid,
			patientName: record.patient?.display_name ?? 'Patient',
			patientNo: record.patient?.patient_no ?? 'Patient number unavailable',
			timezone,
			session: admissionSession(stores),
			encounterUid: record.uid
		};
		AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		AppStore.toggleModals({ name: AppModals.ADMIT_MODAL, open: true, context: next });
	}
	function discharge() {
		if (!stay) return;
		const next = {
			...admissionScope,
			timezone,
			session: admissionSession(stores),
			item: stay,
			fromStay: true
		};
		AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
		AppStore.toggleModals({ name: AppModals.DISCHARGE_MODAL, open: true, context: next });
	}
	const allowed = $derived(canReadEncounters(stores, context.branch_uid));
	let action = $state<EncounterAction | null>(null);
	let tab = $state(untrack(() => context.tab));
	const tabRefs = $state<Record<string, HTMLElement | null>>({
		overview: null,
		investigations: null,
		history: null,
		practitioners: null,
		allergies: null,
		diagnoses: null,
		prescriptions: null,
		'medication-chart': null,
		notes: null,
		vitals: null
	});
	useScrollActiveTab({
		activeTab: () => tab,
		refs: tabRefs,
		fallback: 'overview',
		options: { behavior: 'smooth', inline: 'nearest', block: 'nearest' }
	});
	EncounterStore.actionError = '';
	const saving = $derived(EncounterStore.actionLoading);
	const permitted = $derived(
		record
			? (record.allowed_actions ?? []).filter((a) =>
					canPerformEncounter(stores, context.branch_uid, record, a)
				)
			: []
	);
	$effect(() => {
		if (action && !saving && !permitted.includes(action)) action = null;
	});
	function close() {
		if (!saving) AppStore.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
	}
	async function submit(practitioner: string | undefined = undefined) {
		if (!record || !action) return;
		const success = await EncounterStore.perform(context.branch_uid, record, action, practitioner);
		if (success) action = null;
		await Promise.all([
			client.invalidateQueries({ queryKey: encounters.all(tenant, context.branch_uid) }),
			client.invalidateQueries({ queryKey: appointments.all(tenant, context.branch_uid) })
		]);
	}
	function appointment(uid: string) {
		if (stores.PermissionStore.can(PERMISSIONS.APPOINTMENTS_READ)) {
			close();
			AppStore.toggleModals({
				name: AppModals.APPOINTMENT_DETAILS_MODAL,
				open: true,
				branch_uid: context.branch_uid,
				appointment_uid: uid
			});
		}
	}
</script>

<SheetModal isOpen={AppStore.isOpen.ENCOUNTER_DETAILS_MODAL} closeModal={close}>
	<SheetContent
		class="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
		onInteractOutside={(e) => {
			if (saving) e.preventDefault();
		}}
		onEscapeKeydown={(e) => {
			if (saving) e.preventDefault();
		}}
	>
		<SheetHeader class="shrink-0 border-b p-2 pr-12"
			><SheetTitle>Encounter details</SheetTitle><SheetDescription
				>{record?.encounter_no ?? 'Visit details'} · {branch.data?.data.name ??
					'Current branch'}</SheetDescription
			></SheetHeader
		>
		{#if !allowed}<p role="alert" class="p-4 sm:p-6">
				Your branch session or encounter access changed.
			</p>
		{:else if detail.isPending}<div
				class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
				aria-label="Loading encounter"
			>
				<Skeleton class="h-8 w-2/3" /><Skeleton class="h-5 w-32" /><Skeleton class="h-56 w-full" />
			</div>
		{:else if detail.isError}<EmptyState
				compact
				kind="error"
				title="Couldn’t load encounter"
				description={parseError(detail.error)}
				onAction={() => {
					void detail.refetch();
				}}
			/>
		{:else if record}
			{#if EncounterStore.actionError}<p
					role="alert"
					class="shrink-0 px-4 pt-4 text-sm text-destructive sm:px-6"
				>
					{EncounterStore.actionError}
				</p>{/if}
			{#if action}{#key action}<ActionForm
						branchUid={context.branch_uid}
						{action}
						onSubmit={submit}
						onCancel={() => (action = null)}
					/>{/key}
			{:else}
				<div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
					<div class="space-y-2">
						<h3 class="text-xl font-semibold">
							{record.patient?.display_name ?? 'Patient details unavailable'}
						</h3>
						<p class="text-sm text-muted-foreground">
							{record.patient?.patient_no ?? 'Patient number unavailable'}
						</p>
						<Status status={record.status} />
					</div>
					{#if canReadAllergies(stores, allergyContext)}<AllergySummary
							scope={allergyContext}
							{timezone}
							onView={() => (tab = 'allergies')}
						/>{/if}
					{#if branch.isError}<EmptyState
							compact
							kind="error"
							title="Couldn’t load timezone"
							description={parseError(branch.error)}
							onAction={() => {
								void branch.refetch();
							}}
						/>{/if}
					<Tabs bind:value={tab}
						><TabsList
							class="max-w-full justify-start overflow-x-auto [&>[data-slot=tabs-trigger]]:flex-none"
							><TabsTrigger bind:ref={tabRefs.overview} value="overview">Overview</TabsTrigger
							><TabsTrigger bind:ref={tabRefs.history} value="history">History</TabsTrigger
							><TabsTrigger bind:ref={tabRefs.practitioners} value="practitioners"
								>Practitioners</TabsTrigger
							>
							{#if canReadAllergies(stores, allergyContext)}<TabsTrigger
									bind:ref={tabRefs.allergies}
									value="allergies">Allergies</TabsTrigger
								>{/if}
							{#if canAccessInvestigations(stores, investigationContext)}<TabsTrigger
									bind:ref={tabRefs.investigations}
									value="investigations">Investigations</TabsTrigger
								>{/if}
							{#if canAccessDiagnoses(stores, diagnosisContext)}<TabsTrigger
									bind:ref={tabRefs.diagnoses}
									value="diagnoses">Diagnoses</TabsTrigger
								>{/if}
							{#if canAccessPrescriptions(stores, prescriptionContext)}<TabsTrigger
									bind:ref={tabRefs.prescriptions}
									value="prescriptions">Prescriptions</TabsTrigger
								>{/if}
							{#if canSeeChart}<TabsTrigger
									bind:ref={tabRefs['medication-chart']}
									value="medication-chart">Medication chart</TabsTrigger
								>{/if}
							{#if canAccessNotes(stores, noteContext)}<TabsTrigger
									bind:ref={tabRefs.notes}
									value="notes">Notes</TabsTrigger
								>{/if}
							{#if stores.PermissionStore.can(PERMISSIONS.VITALS_READ)}<TabsTrigger
									bind:ref={tabRefs.vitals}
									value="vitals">Vitals</TabsTrigger
								>{/if}</TabsList
						>
						{#if canReadAllergies(stores, allergyContext)}<TabsContent value="allergies"
								>{#if tab === 'allergies'}<PatientAllergies
										scope={allergyContext}
										encounter={allergyContext}
										writable={record.status === 'in_progress' && !detail.isFetching}
										{timezone}
									/>{/if}</TabsContent
							>{/if}
						{#if canAccessInvestigations(stores, investigationContext)}<TabsContent
								value="investigations"
								>{#if tab === 'investigations'}<InvestigationsList
										context={investigationContext}
										writable={record.status === 'in_progress' && !detail.isFetching}
									/>{/if}</TabsContent
							>{/if}
						{#if canAccessDiagnoses(stores, diagnosisContext)}<TabsContent value="diagnoses"
								>{#if tab === 'diagnoses'}<DiagnosesList
										context={diagnosisContext}
										onCreate={canCreateDiagnosis ? createDiagnosis : undefined}
									/>{/if}</TabsContent
							>{/if}
						{#if canAccessPrescriptions(stores, prescriptionContext)}<TabsContent
								value="prescriptions"
								>{#if tab === 'prescriptions'}<PrescriptionsList
										context={prescriptionContext}
									/>{/if}</TabsContent
							>{/if}
						{#if canSeeChart}<TabsContent value="medication-chart"
								>{#if tab === 'medication-chart'}<MedicationChart
										scope={prescriptionContext}
										patientNo={record.patient?.patient_no ?? 'Patient number unavailable'}
									/>{/if}</TabsContent
							>{/if}
						{#if canAccessNotes(stores, noteContext)}<TabsContent value="notes"
								>{#if tab === 'notes'}<NotesList
										context={noteContext}
										onCreate={canCreateNote ? createNote : undefined}
									/>{/if}</TabsContent
							>{/if}
						<TabsContent value="overview"
							><dl class="mt-4 space-y-4 rounded-xl border p-4 text-sm">
								{#each [{ label: 'Care setting', value: record.encounter_class }, { label: 'Visit type', value: record.encounter_types.join(', ') || 'Not specified' }, { label: 'Practitioner', value: record.primary_practitioner?.display_name ?? (record.primary_practitioner_uid ? 'Practitioner unavailable' : 'Unassigned') }, { label: 'Reason for visit', value: record.reason_for_visit || 'No reason recorded' }, { label: 'Started', value: encounterDate(record.started_at, timezone) }, { label: 'Ended', value: record.ended_at ? encounterDate(record.ended_at, timezone) : 'Not ended' }, { label: 'Created by', value: record.created_by?.display_name ?? 'Staff details unavailable' }, { label: 'Timezone', value: timezone || 'Unavailable' }] as item (item.label)}<div
									>
										<dt class="text-muted-foreground">{item.label}</dt>
										<dd class="mt-1 break-words whitespace-pre-wrap">{item.value}</dd>
									</div>{/each}
							</dl>
							{#if stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ)}<Button
									class="mt-3"
									variant="secondary"
									href={`/patients/${record.patient_uid}`}>View patient</Button
								>{/if}
							{#if stores.PermissionStore.can(PERMISSIONS.APPOINTMENTS_READ) && record.appointment_uids?.length}<div
									class="mt-4 space-y-2"
								>
									<h4 class="text-sm font-medium">Linked appointments</h4>
									{#each record.appointment_uids as uid, i (uid)}<Button
											variant="secondary"
											onclick={() => appointment(uid)}
											>View appointment{record.appointment_uids.length > 1
												? ` ${i + 1}`
												: ''}</Button
										>{/each}
								</div>{/if}
						</TabsContent>
						<TabsContent value="history"
							>{#if tab === 'history'}<History
									branchUid={context.branch_uid}
									encounterUid={record.uid}
									{timezone}
									kind="history"
								/>{/if}</TabsContent
						>
						<TabsContent value="practitioners"
							>{#if tab === 'practitioners'}<History
									branchUid={context.branch_uid}
									encounterUid={record.uid}
									{timezone}
									kind="practitioner-history"
								/>{/if}</TabsContent
						>
						{#if stores.PermissionStore.can(PERMISSIONS.VITALS_READ)}<TabsContent value="vitals">
								{#if tab === 'vitals'}<VitalsList
										scope={vitalsScope}
										onRecord={canRecordVitals ? recordVitals : undefined}
										{timezone}
									/>{/if}
							</TabsContent>{/if}
					</Tabs>
				</div>
				<div class="flex shrink-0 flex-wrap justify-end gap-2 border-t p-4 sm:p-6">
					{#if canCreateDiagnosis}<Button variant="secondary" onclick={createDiagnosis}
							>Add diagnosis</Button
						>{/if}
					{#if canCreateNote}<Button variant="secondary" onclick={createNote}>Write note</Button
						>{/if}
					{#if canRecordVitals}<Button variant="secondary" onclick={recordVitals}
							>Record vitals</Button
						>{/if}
					{#if canAdmit}<Button
							variant="secondary"
							disabled={saving || detail.isFetching}
							onclick={admit}>Admit patient</Button
						>{/if}
					{#if stay}<Button
							variant="secondary"
							disabled={saving || detail.isFetching}
							onclick={discharge}>Discharge patient</Button
						>{/if}
					{#each permitted as a (a)}<Button
							variant={a === 'discontinue'
								? 'destructive'
								: a === 'assign_practitioner'
									? 'secondary'
									: 'default'}
							disabled={saving || detail.isFetching}
							onclick={() => {
								EncounterStore.actionError = '';
								action = a;
							}}>{encounterActionLabels[a]}</Button
						>{/each}<Button variant="secondary" onclick={close}>Close</Button>
				</div>
			{/if}{/if}
	</SheetContent>
</SheetModal>
