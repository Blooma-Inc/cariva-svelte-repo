<script lang="ts">
	import BedSingleIcon from '@lucide/svelte/icons/bed-single';
	import { Button } from '@cariva/ui/components/ui/button/index.js';
	import { stores } from '$lib/store/index.svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import {
		canReadPatientOverview,
		usePatientOverview
	} from '$lib/hooks/patients/use-patient-overview';
	import { admissionSession, canAccessAdmissions } from '$lib/utils/admissions';
	import { encounterBranch } from '$lib/utils/encounter-workspace';
	import { patientName } from '$lib/utils/patient-profile';
	let { data }: { data: LinkedTenantPatientDetails } = $props();
	const branch = $derived(encounterBranch(stores));
	const scope = $derived({
		tenantUid: stores.AppStore.currentTenant.uid ?? '',
		branchUid: branch?.branch_uid ?? ''
	});
	const admission = usePatientOverview(
		() => data.patient_uid,
		() => scope.branchUid,
		'admissions'
	);
	const allowed = $derived(
		canAccessAdmissions(stores, scope, 'admit') &&
			(!canReadPatientOverview(scope.branchUid, 'admissions') ||
				(!admission.isPending && !admission.data))
	);
	function admit() {
		if (allowed && branch)
			stores.AppStore.toggleModals({
				name: AppModals.ADMIT_MODAL,
				open: true,
				context: {
					...scope,
					patientUid: data.patient_uid,
					patientName: patientName(data.patient),
					patientNo: data.patient_no,
					timezone: branch.timezone,
					session: admissionSession(stores)
				}
			});
	}
</script>

{#if allowed}<Button onclick={admit}
		><BedSingleIcon class="size-3" aria-hidden="true" />Admit patient</Button
	>{/if}
