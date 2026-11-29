import { appointmentPath, appointmentDetailPath } from '$lib/requests/appointments';
import { HEALTHCARE_SERVICES, PRACTITIONER_AVAILABILITY, PATIENTS } from '$lib/constants/api';
export const appointments = {
	all: (tenantUid: string, branchUid: string) => ['appointments', tenantUid, branchUid] as const,
	list(tenantUid: string, branchUid: string, params: AppointmentListParams) {
		const snapshot = { ...params };
		return {
			path: appointmentPath(branchUid),
			params: snapshot,
			keys: () => [...appointments.all(tenantUid, branchUid), 'list', snapshot] as const
		};
	},
	day(tenantUid: string, branchUid: string, params: AppointmentCalendarParams) {
		const snapshot = { ...params };
		return {
			path: appointmentPath(branchUid),
			params: snapshot,
			keys: () => [...appointments.all(tenantUid, branchUid), 'day', snapshot] as const
		};
	},
	week(tenantUid: string, branchUid: string, params: AppointmentWeekParams) {
		const snapshot = { ...params };
		return {
			path: appointmentPath(branchUid),
			params: snapshot,
			keys: () => [...appointments.all(tenantUid, branchUid), 'week', snapshot] as const
		};
	},
	month(tenantUid: string, branchUid: string, params: AppointmentCalendarParams) {
		const snapshot = { ...params };
		return {
			path: appointmentPath(branchUid),
			params: snapshot,
			keys: () => [...appointments.all(tenantUid, branchUid), 'month', snapshot] as const
		};
	},
	detail(tenantUid: string, branchUid: string, uid: string) {
		return {
			path: appointmentDetailPath(branchUid, uid),
			keys: () => [...appointments.all(tenantUid, branchUid), 'detail', uid] as const
		};
	},
	summary(tenantUid: string, branchUid: string, params: AppointmentSummaryParams) {
		const snapshot = { ...params };
		return {
			path: `${appointmentPath(branchUid)}/summary`,
			params: snapshot,
			keys: () => [...appointments.all(tenantUid, branchUid), 'summary', snapshot] as const
		};
	},
	bookingContext(tenantUid: string, branchUid: string) {
		return {
			path: `${appointmentPath(branchUid)}/booking-context`,
			keys: () => [...appointments.all(tenantUid, branchUid), 'booking-context'] as const
		};
	},
	availability(tenantUid: string, branchUid: string, params: AppointmentAvailabilityParams | null) {
		const snapshot = params ? { ...params } : null;
		return {
			path: `${appointmentPath(branchUid)}/availability`,
			params: snapshot,
			keys: () => [...appointments.all(tenantUid, branchUid), 'availability', snapshot] as const
		};
	},
	options(
		tenantUid: string,
		branchUid: string,
		kind: 'services' | 'practitioners' | 'patients',
		q = ''
	) {
		const path =
			kind === 'services'
				? HEALTHCARE_SERVICES.BRANCH.replace(':branch_uid', branchUid)
				: kind === 'practitioners'
					? PRACTITIONER_AVAILABILITY.ALL.replace(':branch_uid', branchUid)
					: PATIENTS.ALL;
		return {
			path,
			params: { q: q || undefined, limit: kind === 'patients' ? 10 : 100, offset: 0 },
			keys: () => [...appointments.all(tenantUid, branchUid), 'options', kind, q] as const
		};
	}
};
