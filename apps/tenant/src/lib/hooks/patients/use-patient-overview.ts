import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { decodeJwt } from 'jose';
import { patients } from './fetch-key-factory';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import { encounterBranch } from '$lib/utils/encounter-workspace';
type Records = {
	encounters: EncounterItem;
	appointments: AppointmentListItem;
	admissions: PatientAdmissionSummary;
};
const permissions = {
	encounters: PERMISSIONS.ENCOUNTERS_READ,
	appointments: PERMISSIONS.APPOINTMENTS_READ,
	admissions: PERMISSIONS.ADMISSIONS_READ
};
function viewer() {
	try {
		return decodeJwt<{ user: { uid: string } }>(stores.AuthStore.accessToken).user.uid;
	} catch {
		return '';
	}
}
export function canReadPatientOverview(branch: string, kind: keyof Records) {
	return (
		!!branch &&
		encounterBranch(stores)?.branch_uid === branch &&
		stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ) &&
		stores.PermissionStore.can(permissions[kind])
	);
}
export function usePatientOverview<K extends keyof Records>(
	patient: () => string,
	branch: () => string,
	kind: K
) {
	return createQuery(() => {
		const tenant = stores.AppStore.currentTenant.uid ?? '',
			branchUid = branch(),
			patientUid = patient(),
			actor = viewer();
		const meta = patients.overview(tenant, branchUid, patientUid, kind);
		const allowed = () =>
			!!actor &&
			!!patientUid &&
			actor === viewer() &&
			tenant === stores.AppStore.currentTenant.uid &&
			branchUid === branch() &&
			patientUid === patient() &&
			canReadPatientOverview(branchUid, kind);
		return {
			queryKey: [...meta.keys(), actor, canReadPatientOverview(branchUid, kind)],
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 0,
			queryFn: async ({ signal }) => {
				let offset = 0;
				const now = Date.now();
				while (true) {
					if (!allowed() || signal.aborted)
						throw new Error('Your patient access or branch session changed.');
					const params = {
						...meta.params,
						offset,
						...(kind === 'appointments' ? { period_start: new Date(now).toISOString() } : {})
					};
					const response = (
						await server.get<CarivaServerResp<Records[K][], OffsetPagination>>(meta.path, {
							params,
							signal
						})
					).data;
					if (
						!allowed() ||
						response.data.some(
							(item) =>
								item.tenant_uid !== tenant ||
								item.branch_uid !== branchUid ||
								item.patient_uid !== patientUid ||
								(kind === 'admissions' && item.status !== 'admitted')
						)
					)
						throw new Error('Patient overview does not match this branch session.');
					const result =
						kind === 'appointments'
							? response.data.find(
									(item) =>
										'starts_at' in item &&
										Date.parse(item.starts_at) >= now &&
										item.status === 'booked'
								)
							: response.data[0];
					if (result) return result;
					offset += response.data.length;
					if (kind !== 'appointments' || !response.data.length || offset >= response.meta.total)
						return null;
				}
			}
		};
	});
}
