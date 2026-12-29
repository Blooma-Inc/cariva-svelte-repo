<script lang="ts">
	import type { Component } from 'svelte';
	import { AppModals } from '$lib/store/app/modal-types';
	import { stores } from '$lib/store/index.svelte';

	const ModalsMap = {
		[AppModals.ADMIT_MODAL]: () => import('$lib/components/admissions/admit-modal.svelte'),
		[AppModals.DISCHARGE_MODAL]: () => import('$lib/components/admissions/discharge-modal.svelte'),
		[AppModals.ATTENDING_MODAL]: () => import('$lib/components/admissions/attending-modal.svelte'),
		[AppModals.BED_MODAL]: () => import('$lib/components/beds/bed-modal.svelte'),
		[AppModals.DOSE_CORRECTION_MODAL]: () =>
			import('$lib/components/doses/correct-dose-modal.svelte'),
		[AppModals.DOSE_MODAL]: () => import('$lib/components/doses/dose-modal.svelte'),
		[AppModals.PRESCRIPTION_MODAL]: () =>
			import('$lib/components/prescriptions/prescription-modal.svelte'),
		[AppModals.INVESTIGATION_CARE_MODAL]: () =>
			import('$lib/components/investigations/care-modal.svelte'),
		[AppModals.INVESTIGATION_MODAL]: () =>
			import('$lib/components/investigations/order-modal.svelte'),
		[AppModals.ALLERGY_MODAL]: () => import('$lib/components/allergies/allergy-modal.svelte'),
		[AppModals.CHANGE_PASSWORD_MODAL]: () =>
			import('$lib/components/modals/change-password-modal.svelte'),
		[AppModals.CLINICAL_NOTE_MODAL]: () =>
			import('$lib/components/clinical-notes/note-modal.svelte'),
		[AppModals.VITALS_FORM_MODAL]: () => import('$lib/components/vitals/vitals-form-modal.svelte'),
		[AppModals.QUICK_REGISTRATION_MODAL]: () =>
			import('$routes/(protected)/patients/modals/quick-registration-modal.svelte'),
		[AppModals.IDENTITY_CORRECTION_CREATE_MODAL]: () =>
			import('$lib/components/identity-corrections/create-modal.svelte'),
		[AppModals.IDENTITY_CORRECTION_MODAL]: () =>
			import('$lib/components/identity-corrections/review-modal.svelte'),
		[AppModals.PATIENT_PROFILE_EDIT_MODAL]: () =>
			import('$lib/components/patients/profile-edit-modal.svelte'),
		[AppModals.ENCOUNTER_DETAILS_MODAL]: () =>
			import('$lib/components/encounters/encounter-details-modal.svelte'),
		[AppModals.DIAGNOSIS_MODAL]: () => import('$lib/components/diagnoses/diagnosis-modal.svelte'),
		[AppModals.APPOINTMENT_DETAILS_MODAL]: () =>
			import('$lib/components/appointments/appointment-details-modal.svelte'),
		[AppModals.APPOINTMENT_FORM_MODAL]: () =>
			import('$lib/components/appointments/appointment-form-modal.svelte'),
		[AppModals.PRACTITIONER_SCHEDULE_MODAL]: () =>
			import('$lib/components/scheduling/practitioner-schedule-modal.svelte'),
		[AppModals.BRANCH_HEALTHCARE_SERVICE_MODAL]: () =>
			import('$routes/(protected)/branches/[id]/modals/branch-healthcare-service-modal.svelte'),
		[AppModals.HEALTHCARE_SERVICE_MODAL]: () =>
			import('$routes/(protected)/healthcare-services/modals/healthcare-service-modal.svelte'),
		[AppModals.ENCOUNTER_FORM_MODAL]: () =>
			import('$routes/(protected)/patients/modals/encounter-form-modal.svelte'),
		[AppModals.PATIENT_PROFILE_MODAL]: () =>
			import('$routes/(protected)/patients/components/patient-profile-panel.svelte'),
		[AppModals.DONE]: () => import('$lib/components/modals/done-modal.svelte'),
		[AppModals.DYNAMIC]: () => import('$lib/components/modals/dynamic-modal.svelte'),
		[AppModals.ACCOUNT_LOCKED_MODAL]: () =>
			import('$lib/components/modals/account-locked-modal.svelte'),
		[AppModals.RESET_USER_PASSWORD_MODAL]: () =>
			import('$lib/components/modals/reset-user-password-modal.svelte'),
		[AppModals.DEACTIVATED_ACCOUNT_MODAL]: () =>
			import('$lib/components/modals/deactivated-account-modal.svelte'),
		[AppModals.SETUP_TFA_MODAL]: () => import('$lib/components/modals/setup-tfa-modal.svelte'),
		[AppModals.ENABLE_TFA_MODAL]: () => import('$lib/components/modals/enable-tfa-modal.svelte'),
		[AppModals.TFA_BACKUP_CODES]: () =>
			import('$lib/components/modals/tfa-backup-codes-modal.svelte'),
		[AppModals.TFA_VERIFICATION_MODAL]: () =>
			import('$lib/components/modals/tfa-verification-modal.svelte'),
		[AppModals.FORGOT_PWD_MODAL]: () => import('$lib/components/modals/forgot-pwd-modal.svelte'),
		[AppModals.SESSION_TIMEOUT_MODAL]: () =>
			import('$lib/components/modals/session-timeout-modal.svelte'),
		[AppModals.LOGOUT_MODAL]: () => import('$lib/components/modals/logout-modal.svelte'),
		[AppModals.REQUEST_EMAIL_VERIFICATION_MODAL]: () =>
			import('$lib/components/modals/request-email-verification-modal.svelte'),
		[AppModals.WARD_FORM_MODAL]: () =>
			import('$routes/(protected)/wards/modals/ward-form-modal.svelte'),
		[AppModals.BRANCH_FORM_MODAL]: () =>
			import('$routes/(protected)/branches/modals/branch-form-modal.svelte'),
		[AppModals.STAFF_FORM_MODAL]: () =>
			import('$routes/(protected)/staff/modals/staff-form-modal.svelte'),
		[AppModals.PROFILE_FORM_MODAL]: () =>
			import('$routes/(protected)/profile/modals/profile-form-modal.svelte'),
		[AppModals.BRANCH_OPERATING_HOURS_FROM]: () =>
			import('$routes/(protected)/branches/[id]/modals/branch-operating-hours.svelte'),
		[AppModals.STAFF_PERMISSION_OVERRIDE_MODAL]: () =>
			import('$routes/(protected)/staff/modals/staff-permission-override-modal.svelte')
	};

	let { AppStore } = stores;
	const modalImports: Partial<Record<string, Promise<{ default: Component }>>> = {};
	const modalNames = Object.keys(ModalsMap) as (keyof typeof ModalsMap)[];
	function loadModal(name: keyof typeof ModalsMap) {
		let pending = modalImports[name];
		if (!pending) {
			const load: () => Promise<{ default: Component }> = ModalsMap[name];
			pending = load().catch((error) => {
				delete modalImports[name];
				throw error;
			});
			modalImports[name] = pending;
		}
		return pending;
	}

	const openModals = $derived(modalNames.filter((name) => AppStore.isOpen[name]));
</script>

{#each openModals as name, index (name)}
	{#await loadModal(name) then { default: Modal }}
		<Modal key="{name}_{index}" />
	{/await}
{/each}
