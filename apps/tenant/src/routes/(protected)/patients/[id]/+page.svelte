<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getLocalTimeZone } from '@internationalized/date';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { EmptyState } from '@cariva/ui/components/empty-state/index.js';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Pencil from '@lucide/svelte/icons/pencil';
	import ClipboardList from '@lucide/svelte/icons/clipboard-list';
	import FilePenLine from '@lucide/svelte/icons/file-pen-line';
	import { AppModals } from '$lib/store/app/modal-types';
	import RequestList from '$lib/components/identity-corrections/request-list.svelte';
	import {
		canCreateCorrection,
		canReadCorrections,
		correctionActionLabel
	} from '$lib/utils/identity-corrections';
	import { profileEditSession } from '$lib/utils/patient-profile-edit';
	import { stores } from '$lib/store/index.svelte';
	import { PERMISSIONS } from '$lib/configs/permissions';
	import { useFetchPatient } from '$lib/hooks/patients/use-fetch-patient';
	import { patientName, patientTab, type PatientTab } from '$lib/utils/patient-profile';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import { canBookAppointments } from '$lib/utils/appointment-booking';
	import { isTimezone } from '$lib/validators/branch-hours';
	import { parseError } from '$lib/utils/errorHandler';
	import AdmitPatient from './components/admit-patient.svelte';
	import Appointments from './components/patient-appointments.svelte';
	import Encounters from './components/patient-encounter-workspace.svelte';
	import PatientRecord from './components/patient-record.svelte';
	import PatientAllergies from '$lib/components/allergies/patient-allergies.svelte';
	import { canReadAllergies } from '$lib/utils/allergies';
	import PatientVitals from '$lib/components/vitals/patient-vitals.svelte';
	import { canReadPatientVitals } from '$lib/utils/patient-vitals';
	import InvestigationHistory from '$lib/components/investigations/collection.svelte';
	import { canReadInvestigationHistory } from '$lib/utils/investigations';
	import Overview from './components/patient-overview.svelte';
	import Loading from './components/patient-record-skeleton.svelte';
	const patientUid = $derived(page.params.id ?? '');
	const query = useFetchPatient(() => patientUid);
	const branch = $derived(encounterBranch(stores));
	const timezone = $derived(
		branch && isTimezone(branch.timezone) ? branch.timezone : getLocalTimeZone()
	);
	const canRead = $derived(stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ));
	const canSeeEncounters = $derived(
		stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ) ||
			stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE)
	);
	const canSeeAppointments = $derived(stores.PermissionStore.can(PERMISSIONS.APPOINTMENTS_READ));
	const canSeeCorrections = $derived(canReadCorrections(stores));
	const canSeeAllergies = $derived(canReadAllergies(stores));
	const canSeeInvestigations = $derived(canReadInvestigationHistory(stores));
	const canSeeVitals = $derived(canReadPatientVitals(stores));
	const tab = $derived(
		patientTab(
			page.url.searchParams.get('tab'),
			canSeeEncounters,
			canSeeAppointments,
			canSeeCorrections,
			canSeeVitals,
			canSeeAllergies,
			canSeeInvestigations
		)
	);
	const canCreate = $derived(!!branch && stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE));
	const canBook = $derived(canBookAppointments(stores, branch?.branch_uid ?? ''));
	const readOnly = $derived(
		!canCreate &&
			!canBook &&
			![
				PERMISSIONS.PATIENTS_PROFILE_UPDATE,
				PERMISSIONS.CORRECTIONS_CREATE,
				PERMISSIONS.APPOINTMENTS_UPDATE,
				PERMISSIONS.ENCOUNTERS_UPDATE,
				PERMISSIONS.ENCOUNTERS_CLOSE,
				PERMISSIONS.ADMISSIONS_CREATE
			].some((permission) => stores.PermissionStore.can(permission))
	);
	function changeTab(value: PatientTab) {
		const url = new URL(page.url);
		url.searchParams.set(
			'tab',
			patientTab(
				value,
				canSeeEncounters,
				canSeeAppointments,
				canSeeCorrections,
				canSeeVitals,
				canSeeAllergies,
				canSeeInvestigations
			)
		);
		void goto(
			resolve(`/(protected)/patients/[id]?${url.searchParams.toString()}`, { id: patientUid }),
			{
				keepFocus: true,
				noScroll: true
			}
		);
	}
</script>

<svelte:head
	><title
		>{query.data
			? `${patientName(query.data.patient)} · Cariva`
			: 'Patient details · Cariva'}</title
	></svelte:head
>
<div class="flex min-w-0 flex-col gap-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<Button variant="ghost" href={resolve('/(protected)/patients')}
			><ArrowLeft class="size-3" />Back to patient list</Button
		>
		<div class="flex flex-wrap gap-2">
			{#if query.data && canSeeCorrections}<Button
					variant="secondary"
					onclick={() => {
						if (canReadCorrections(stores)) changeTab('corrections');
					}}><ClipboardList class="size-3" aria-hidden="true" />View requests</Button
				>{/if}
			{#if query.data && profileEditSession(stores)}<Button
					variant="info"
					onclick={() => {
						if (query.data && profileEditSession(stores))
							stores.AppStore.toggleModals({
								name: AppModals.PATIENT_PROFILE_EDIT_MODAL,
								open: true,
								patient_uid: patientUid,
								link_uid: query.data.uid
							});
					}}><Pencil class="size-3" />Update details</Button
				>{/if}
			{#if query.data && canCreateCorrection(stores)}<Button
					variant="warning"
					onclick={() => {
						if (canCreateCorrection(stores))
							stores.AppStore.toggleModals({
								name: AppModals.IDENTITY_CORRECTION_CREATE_MODAL,
								open: true,
								patient_uid: patientUid
							});
					}}
					><FilePenLine class="size-3" aria-hidden="true" />{correctionActionLabel(stores)}</Button
				>{/if}
			{#if query.data}<AdmitPatient data={query.data} />{/if}
		</div>
	</div>
	{#if !canRead}<EmptyState
			title="Patient access restricted"
			description="You do not have permission to view this patient record."
		/>
	{:else if query.isPending}<Loading />
	{:else if query.isError}<EmptyState
			kind="error"
			title="Unable to load patient"
			description={parseError(query.error)}
			onAction={() => {
				void query.refetch();
			}}
		/>
	{:else if query.data}{#key `${stores.AppStore.currentTenant.uid}:${patientUid}`}
			{#snippet overview()}<Overview
					data={query.data!}
					onAppointments={canSeeAppointments ? () => changeTab('appointments') : undefined}
					onEncounters={stores.PermissionStore.can(PERMISSIONS.ENCOUNTERS_READ)
						? () => changeTab('encounters')
						: undefined}
				/>{/snippet}
			{#snippet appointmentContent()}<Appointments data={query.data!} />{/snippet}
			{#snippet correctionContent()}<RequestList patient={patientUid} />{/snippet}
			{#snippet encounterContent()}<Encounters {patientUid} />{/snippet}
			{#snippet vitalsContent()}<PatientVitals
					scope={{
						tenantUid: stores.AppStore.currentTenant.uid ?? '',
						patientUid,
						linkUid: query.data!.uid
					}}
				/>{/snippet}
			{#snippet investigationContent()}<InvestigationHistory
					scope={{
						kind: 'patient',
						tenantUid: stores.AppStore.currentTenant.uid ?? '',
						patientUid,
						linkUid: query.data!.uid
					}}
				/>{/snippet}
			{#snippet allergyContent()}<PatientAllergies
					scope={{
						tenantUid: stores.AppStore.currentTenant.uid ?? '',
						patientUid,
						linkUid: query.data!.uid
					}}
					{timezone}
				/>{/snippet}
			<PatientRecord
				data={query.data}
				{tab}
				onTabChange={changeTab}
				{overview}
				appointments={canSeeAppointments ? appointmentContent : undefined}
				encounters={canSeeEncounters ? encounterContent : undefined}
				corrections={canSeeCorrections ? correctionContent : undefined}
				vitals={canSeeVitals ? vitalsContent : undefined}
				allergies={canSeeAllergies ? allergyContent : undefined}
				investigations={canSeeInvestigations ? investigationContent : undefined}
				{readOnly}
				{timezone}
			/>
		{/key}{/if}
</div>
