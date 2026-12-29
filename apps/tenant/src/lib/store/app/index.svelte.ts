import type { RootStore } from '../index.svelte';
import initializer from '$lib/utils/initializers';
import { AppModals, type TAppModalsAction } from './modal-types';

const INIT_IS_OPEN = initializer(AppModals, false);

const INIT_IS_LOADING = {
	editSubPlan: false
};

class AppStore {
	admitModal = $state<AdmitContext | null>(null);
	dischargeModal = $state<DischargeContext | null>(null);
	attendingModal = $state<AttendingContext | null>(null);
	bedModal = $state<BedContext | null>(null);
	doseCorrectionModal = $state<DoseCorrectionContext | null>(null);
	doseModal = $state<DoseContext | null>(null);
	prescriptionModal = $state<PrescriptionContext | null>(null);
	investigationCareModal = $state<InvestigationCareContext | null>(null);
	investigationModal = $state<InvestigationModalContext | null>(null);
	allergyModal = $state<AllergyContext | null>(null);
	diagnosisModal = $state<DiagnosisContext | null>(null);
	clinicalNoteModal = $state<ClinicalNoteContext | null>(null);
	vitalsFormModal = $state<VitalsFormContext | null>(null);
	quickRegistrationModal = $state({ session: '' });
	identityCorrectionCreateModal = $state({ patient_uid: '' });
	identityCorrectionModal = $state({ request_uid: '', patient_uid: '' });
	rootStore: RootStore;

	currentTenant: Partial<CurrentTenant> = $state({});
	nonce = 0;
	resendingTokenState: TResendTokenState = $state('idle');
	isLoading = $state({ ...INIT_IS_LOADING });
	errors = $state(initializer(this.isLoading, ''));
	isOpen = $state({ ...INIT_IS_OPEN });

	doneModal = $state({
		text: '',
		subText: '',
		ctaText: '',
		showClose: true
	});

	dynamicModal = $state({
		title: '',
		description: '',
		btnText: '',
		btnFn: () => {}
	});

	accountLockedModal = $state({
		remaining_time_in_seconds: 0
	});

	plansFormModal = $state({
		plan_uid: ''
	});

	branchModal = $state({
		branch_uid: '',
		branch_name: '',
		working_hours: '',
		timezone: ''
	});

	patientProfileEditModal = $state({ patient_uid: '', link_uid: '' });
	encounterDetailsModal = $state({ branch_uid: '', encounter_uid: '', tab: 'overview' });
	appointmentDetailsModal = $state({ branch_uid: '', appointment_uid: '' });
	appointmentModal = $state<{
		patient: { uid: string; label: string } | null;
		date: string | null;
	}>({ patient: null, date: null });

	encounterModal = $state({ patient_uid: '', branch_uid: '', branch_name: '' });

	practitionerScheduleModal = $state<{
		context: PractitionerScheduleContext | null;
		record_uid: string;
		mode: 'view' | 'form';
	}>({ context: null, record_uid: '', mode: 'form' });

	branchHealthcareServiceModal = $state<{
		branch_uid: string;
		branch_name: string;
		timezone: string;
		branch_is_active: boolean;
		service_uid: string;
		mode: 'view' | 'form' | 'status';
	}>({
		branch_uid: '',
		branch_name: '',
		timezone: '',
		branch_is_active: false,
		service_uid: '',
		mode: 'form'
	});

	healthcareServiceModal = $state<{ service_uid: string; mode: 'view' | 'form' | 'status' }>({
		service_uid: '',
		mode: 'form'
	});

	patientModal = $state({ patient_uid: '' });

	wardModal = $state<{ branch_uid: string; branch_name: string; ward: WardItem | null }>({
		branch_uid: '',
		branch_name: '',
		ward: null
	});

	tfaModal = $state({
		qr_code_url: '',
		codes: ''
	});

	userModal = $state({
		user_uid: ''
	});

	loadingSubPlanUid: string | null = $state(null);

	constructor(rootStore: RootStore) {
		this.rootStore = rootStore;
	}

	setModalOpenState(name: AppModals, open?: boolean) {
		this.isOpen[name] = typeof open === 'undefined' ? !this.isOpen[name] : open;
	}

	/**
	 * @param modal optional options to be passed to the modal, use the enum `AppModals` to specify
	 * the modal name, if no options are passed, all modals will be closed
	 */
	toggleModals(modal: TAppModalsAction = {}) {
		switch (modal.name) {
			case AppModals.ADMIT_MODAL:
				this.admitModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.DISCHARGE_MODAL:
				this.dischargeModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.ATTENDING_MODAL:
				this.attendingModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.BED_MODAL:
				this.bedModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.DOSE_CORRECTION_MODAL:
				this.doseCorrectionModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.DOSE_MODAL:
				this.doseModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.PRESCRIPTION_MODAL:
				this.prescriptionModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.INVESTIGATION_CARE_MODAL:
				this.investigationCareModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.INVESTIGATION_MODAL:
				this.investigationModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.ALLERGY_MODAL:
				this.allergyModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.DIAGNOSIS_MODAL:
				this.diagnosisModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.CLINICAL_NOTE_MODAL:
				this.clinicalNoteModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.VITALS_FORM_MODAL:
				this.vitalsFormModal = modal.open ? { ...modal.context } : null;
				break;
			case AppModals.QUICK_REGISTRATION_MODAL:
				if (modal.open) this.quickRegistrationModal = { session: modal.session };
				break;
			case AppModals.IDENTITY_CORRECTION_CREATE_MODAL:
				if (modal.open) this.identityCorrectionCreateModal = { patient_uid: modal.patient_uid };
				break;
			case AppModals.IDENTITY_CORRECTION_MODAL:
				if (modal.open)
					this.identityCorrectionModal = {
						request_uid: modal.request_uid,
						patient_uid: modal.patient_uid ?? ''
					};
				break;
			case AppModals.PATIENT_PROFILE_EDIT_MODAL:
				if (modal.open)
					this.patientProfileEditModal = {
						patient_uid: modal.patient_uid,
						link_uid: modal.link_uid
					};
				break;
			case AppModals.ENCOUNTER_DETAILS_MODAL:
				if (modal.open)
					this.encounterDetailsModal = {
						branch_uid: modal.branch_uid,
						encounter_uid: modal.encounter_uid,
						tab: modal.tab ?? 'overview'
					};
				break;
			case AppModals.APPOINTMENT_DETAILS_MODAL:
				if (modal.open)
					this.appointmentDetailsModal = {
						branch_uid: modal.branch_uid,
						appointment_uid: modal.appointment_uid
					};
				break;
			case AppModals.APPOINTMENT_FORM_MODAL:
				if (modal.open)
					this.appointmentModal = { patient: modal.patient ?? null, date: modal.date ?? null };
				break;
			case AppModals.PRACTITIONER_SCHEDULE_MODAL:
				if (modal.open)
					this.practitionerScheduleModal = {
						context: modal.context,
						record_uid: modal.record_uid ?? '',
						mode: modal.mode
					};
				break;
			case AppModals.BRANCH_HEALTHCARE_SERVICE_MODAL:
				if (modal.open)
					this.branchHealthcareServiceModal = {
						branch_uid: modal.branch_uid,
						branch_name: modal.branch_name,
						timezone: modal.timezone,
						branch_is_active: modal.branch_is_active,
						service_uid: modal.service_uid ?? '',
						mode: modal.mode
					};
				break;
			case AppModals.HEALTHCARE_SERVICE_MODAL:
				if (modal.open)
					this.healthcareServiceModal = { service_uid: modal.service_uid ?? '', mode: modal.mode };
				break;
			case '':
				break;
			case AppModals.DONE:
				if (modal.open) {
					this.doneModal = {
						text: modal.text,
						subText: modal.subText,
						ctaText: modal.ctaText ?? 'Got it',
						showClose: modal.showClose ?? true
					};
				}
				break;
			case AppModals.DYNAMIC:
				if (modal.open) {
					this.dynamicModal = {
						title: modal.title,
						description: modal.description ?? '',
						btnText: modal.btnText,
						btnFn: modal.btnFn
					};
				}
				break;
			case AppModals.ACCOUNT_LOCKED_MODAL:
				if (modal.open) {
					this.accountLockedModal = {
						remaining_time_in_seconds: modal.remaining_time_in_seconds
					};
				}
				break;
			case AppModals.SETUP_TFA_MODAL:
				if (modal.open) {
					this.tfaModal.qr_code_url = modal.qr_code_url;
				}
				break;
			case AppModals.TFA_BACKUP_CODES:
				if (modal.open) {
					this.tfaModal.codes = modal.codes;
				}
				break;
			case AppModals.ENCOUNTER_FORM_MODAL:
				if (modal.open) {
					this.encounterModal = {
						patient_uid: modal.patient_uid,
						branch_uid: modal.branch_uid ?? '',
						branch_name: modal.branch_name ?? ''
					};
				}
				break;
			case AppModals.PATIENT_PROFILE_MODAL:
				if (modal.open) this.patientModal.patient_uid = modal.patient_uid;
				break;
			case AppModals.WARD_FORM_MODAL:
				if (modal.open) {
					this.wardModal = {
						branch_uid: modal.branch_uid,
						branch_name: modal.branch_name,
						ward: modal.ward ?? null
					};
				}
				break;
			case AppModals.BRANCH_FORM_MODAL:
				if (modal.open) {
					this.branchModal.branch_uid = modal.branch_uid;
				}
				break;
			case AppModals.BRANCH_OPERATING_HOURS_FROM:
				if (modal.open) {
					this.branchModal.branch_uid = modal.branch_uid;
					this.branchModal.working_hours = modal.working_hours;
					this.branchModal.timezone = modal.timezone;
				}
				break;
			case AppModals.STAFF_FORM_MODAL:
			case AppModals.STAFF_PERMISSION_OVERRIDE_MODAL:
			case AppModals.RESET_USER_PASSWORD_MODAL:
				if (modal.open) {
					this.userModal.user_uid = modal.user_uid;
				}
				break;
			default:
				if (!modal.name) {
					this.admitModal = null;
					this.dischargeModal = null;
					this.attendingModal = null;
					this.bedModal = null;
					this.doseCorrectionModal = null;
					this.doseModal = null;
					this.diagnosisModal = null;
					this.prescriptionModal = null;
					this.investigationModal = null;
					this.investigationCareModal = null;
					this.allergyModal = null;
					this.clinicalNoteModal = null;
					this.vitalsFormModal = null;
					this.isOpen = { ...INIT_IS_OPEN };
				}
				break;
		}
		if (modal.name && AppModals[modal.name] !== undefined) {
			this.setModalOpenState(modal.name, modal.open);
		}

		this.nonce = Date.now() + Math.random();
	}
}

export default AppStore;
