import { vi } from 'vitest';
import { AxiosError } from 'axios';

export const uid = (n: number) => `8186b124-f8f4-41df-90c8-${String(n).padStart(12, '0')}`;
export const ids = {
	tenant: uid(1),
	branch: uid(2),
	actor: uid(3),
	patient: uid(4),
	visit: uid(5),
	stay: uid(6),
	doctor: uid(7),
	bed: uid(8),
	ward: uid(9)
};
export const access = { permissions: new Set<string>(), assigned: true };
export const modals = {
	admitModal: null as AdmitContext | null,
	dischargeModal: null as DischargeContext | null,
	attendingModal: null as AttendingContext | null,
	bedModal: null as BedContext | null,
	doseCorrectionModal: null as DoseCorrectionContext | null,
	doseModal: null as DoseContext | null
};
const token = [
	{ alg: 'none' },
	{ user: { uid: ids.actor, tenant_uid: ids.tenant, branch_uid: ids.branch } }
]
	.map((part) => btoa(JSON.stringify(part)).replace(/=+$/, ''))
	.join('.');
export const stores = {
	AppStore: {
		currentTenant: { uid: ids.tenant },
		isOpen: {
			ADMIT_MODAL: true,
			DISCHARGE_MODAL: true,
			ATTENDING_MODAL: true,
			BED_MODAL: true,
			DOSE_CORRECTION_MODAL: true,
			DOSE_MODAL: true
		},
		get admitModal() {
			return modals.admitModal;
		},
		get dischargeModal() {
			return modals.dischargeModal;
		},
		get attendingModal() {
			return modals.attendingModal;
		},
		get bedModal() {
			return modals.bedModal;
		},
		get doseCorrectionModal() {
			return modals.doseCorrectionModal;
		},
		get doseModal() {
			return modals.doseModal;
		},
		toggleModals: vi.fn()
	},
	AuthStore: {
		sessionKey: 'viewer',
		accessToken: `${token}.signature`,
		get user() {
			return {
				branch_assignments: access.assigned
					? [
							{
								revoked_at: null,
								branch: {
									uid: ids.branch,
									name: 'Surulere branch',
									timezone: 'Africa/Lagos',
									is_active: true
								}
							}
						]
					: []
			};
		}
	},
	PermissionStore: {
		can: (permission: string) => access.permissions.has(permission),
		canAll: (list: string[]) => list.every((permission) => access.permissions.has(permission))
	}
};
export const admission = (over: Partial<AdmissionItem> = {}): AdmissionItem => ({
	uid: uid(20),
	tenant_uid: ids.tenant,
	branch_uid: ids.branch,
	patient_uid: ids.patient,
	encounter_uid: ids.stay,
	encounter_no: 'ENC/2026/000140',
	source_encounter_uid: ids.visit,
	admission_no: 'ADM/2026/0010',
	status: 'admitted',
	source: 'outpatient',
	reason_for_admission: 'Severe malaria',
	admitted_at: '2026-12-26T10:20:00Z',
	attending_uid: ids.doctor,
	discharged_at: null,
	discharged_by_uid: null,
	discharge_disposition: null,
	patient: { uid: ids.patient, display_name: 'Musa Garba', patient_no: 'CAR/SRH/0512' },
	attending: { uid: ids.doctor, display_name: 'Amina Bello' },
	current_bed: {
		assignment_uid: uid(30),
		bed_uid: ids.bed,
		bed_label: 'Bed 4',
		ward_uid: ids.ward,
		ward_name: 'Male ward',
		assigned_at: '2026-12-26T10:30:00Z'
	},
	allowed_actions: ['discharge'],
	...over
});
export const visit = (over: Partial<EncounterItem> = {}) =>
	({
		uid: ids.visit,
		tenant_uid: ids.tenant,
		branch_uid: ids.branch,
		patient_uid: ids.patient,
		part_of_encounter_uid: null,
		encounter_no: 'ENC/2026/000131',
		encounter_class: 'outpatient',
		status: 'in_progress',
		started_at: '2026-12-26T08:40:00Z',
		...over
	}) as EncounterItem;
export const list = (rows: unknown[], total = rows.length) => ({
	data: { data: rows, meta: { total, page: 1, per_page: 10, total_pages: 1 }, message: '' }
});
export const refusal = (status: number, code: string, message = 'Raw server text') =>
	Object.assign(new AxiosError('Refused'), {
		response: { status, data: { code, message, status } }
	});
