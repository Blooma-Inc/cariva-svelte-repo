import { resolve } from '$app/paths';
import type { RouteId, RouteParams } from '$app/types';
import { PERMISSIONS } from '$lib/configs/permissions';

export class Route<T extends RouteId = RouteId> {
	path: T;
	title: string;
	description: string;
	requiredPermission?: string;
	isProtected: boolean;

	constructor({
		path,
		title,
		description = '',
		requiredPermission,
		isProtected
	}: {
		path: T;
		title: string;
		description?: string;
		requiredPermission?: string;
		isProtected: boolean;
	}) {
		this.path = path;
		this.title = title;
		this.description = description;
		this.requiredPermission = requiredPermission;
		this.isProtected = isProtected;
	}

	resolve(...params: RouteParams<T> extends Record<string, never> ? [] : [params: RouteParams<T>]) {
		const resolveRoute = resolve as unknown as (
			path: T,
			...args: typeof params
		) => ReturnType<typeof resolve>;
		return resolveRoute(this.path, ...params);
	}

	matches(pathname: string) {
		if (this.path === '/') {
			return pathname === '/';
		}

		const basePath = this.path.replace(/\/\[[^/]+\]$/, '');
		return pathname === basePath || pathname.startsWith(`${basePath}/`);
	}
}

class Routes {
	LABORATORY = new Route({
		path: '/(protected)/laboratory',
		title: 'Laboratory',
		isProtected: true,
		requiredPermission: PERMISSIONS.LABORATORY_READ
	});
	INVESTIGATIONS = new Route({
		path: '/(protected)/investigations',
		title: 'Clinical follow-up',
		isProtected: true,
		requiredPermission: PERMISSIONS.INVESTIGATIONS_READ
	});
	// auth
	LOGIN = new Route({
		path: '/auth/login',
		title: 'Login',
		description: 'Login page',
		isProtected: false
	});
	RESET_PWD = new Route({
		path: '/auth/reset-password/[token]',
		title: 'Password Reset',
		description: '',
		isProtected: false
	});
	VERIFY = new Route({
		path: '/auth/verify',
		title: 'Email Verification',
		description: '',
		isProtected: false
	});

	// protected
	DASHBOARD = new Route({
		path: '/',
		title: 'Dashboard',
		isProtected: true
	});
	BRANCHES = new Route({
		path: '/(protected)/branches',
		title: 'Branches',
		isProtected: true,
		requiredPermission: PERMISSIONS.BRANCHES_READ
	});
	SINGLE_BRANCH = new Route({
		path: '/(protected)/branches/[id]',
		title: '',
		isProtected: true,
		requiredPermission: PERMISSIONS.BRANCHES_READ
	});
	STAFF = new Route({
		path: '/(protected)/staff',
		title: 'Staff',
		isProtected: true,
		requiredPermission: PERMISSIONS.STAFF_READ
	});
	SINGLE_STAFF = new Route({
		path: '/(protected)/staff/[id]',
		title: 'Staff',
		isProtected: true,
		requiredPermission: PERMISSIONS.STAFF_READ
	});
	APPOINTMENTS = new Route({
		path: '/(protected)/appointments',
		title: 'Appointments',
		isProtected: true,
		requiredPermission: PERMISSIONS.APPOINTMENTS_READ
	});
	HEALTHCARE_SERVICES = new Route({
		path: '/(protected)/healthcare-services',
		title: 'Healthcare Services',
		isProtected: true,
		requiredPermission: PERMISSIONS.HEALTHCARE_SERVICES_READ
	});
	ADMISSIONS = new Route({
		path: '/(protected)/admissions',
		title: 'Admissions',
		isProtected: true,
		requiredPermission: PERMISSIONS.ADMISSIONS_READ
	});
	MEDICATION_ROUND = new Route({
		path: '/(protected)/medication-round',
		title: 'Medication round',
		isProtected: true,
		requiredPermission: PERMISSIONS.MEDICATION_ADMINISTRATIONS_READ
	});
	WARDS = new Route({
		path: '/(protected)/wards',
		title: 'Wards',
		isProtected: true,
		requiredPermission: PERMISSIONS.WARDS_READ
	});
	PATIENTS = new Route({
		path: '/(protected)/patients',
		title: 'Patients',
		isProtected: true,
		requiredPermission: PERMISSIONS.PATIENTS_READ
	});
	PATIENT_REQUESTS = new Route({
		path: '/(protected)/patients/requests',
		title: 'Requests',
		isProtected: true,
		requiredPermission: PERMISSIONS.CORRECTIONS_READ
	});
	SINGLE_PATIENT = new Route({
		path: '/(protected)/patients/[id]',
		title: 'Patient details',
		isProtected: true,
		requiredPermission: PERMISSIONS.PATIENTS_READ
	});
	PATIENT_ENCOUNTERS = new Route({
		path: '/(protected)/patients/[id]/encounters',
		title: 'Patient encounters',
		isProtected: true,
		requiredPermission: PERMISSIONS.PATIENTS_READ
	});
	PATIENTS_REGISTRATION = new Route({
		path: '/(protected)/patients/register',
		title: 'Patients',
		isProtected: true,
		requiredPermission: PERMISSIONS.PATIENT_REGISTER
	});
	AUDIT_LOGS = new Route({
		path: '/(protected)/audit-logs',
		title: 'Audit Logs',
		isProtected: true,
		requiredPermission: PERMISSIONS.AUDIT_READ
	});
	NOTIFICATION = new Route({
		path: '/(protected)/notifications',
		title: 'Notifications',
		description: 'Users Notification',
		isProtected: true
	});
	PROFILE = new Route({
		path: '/(protected)/profile',
		title: 'Profile',
		description: 'User Profile',
		isProtected: true
	});
	SETTINGS = new Route({
		path: '/(protected)/settings',
		title: 'Settings',
		description: 'Users Settings',
		isProtected: true
	});

	allRoutes() {
		return [
			this.LOGIN,
			this.RESET_PWD,
			this.VERIFY,
			this.DASHBOARD,
			this.BRANCHES,
			this.SINGLE_BRANCH,
			this.STAFF,
			this.SINGLE_STAFF,
			this.PATIENTS,
			this.PATIENT_REQUESTS,
			this.PATIENTS_REGISTRATION,
			this.SINGLE_PATIENT,
			this.PATIENT_ENCOUNTERS,
			this.AUDIT_LOGS,
			this.PROFILE,
			this.NOTIFICATION,
			this.SETTINGS,
			this.ADMISSIONS,
			this.MEDICATION_ROUND,
			this.WARDS,
			this.HEALTHCARE_SERVICES,
			this.APPOINTMENTS,
			this.LABORATORY,
			this.INVESTIGATIONS
		];
	}
}

const ROUTES = new Routes();

export function getRoute(routeId: string | undefined) {
	if (!routeId) return undefined;

	return ROUTES.allRoutes().find((route) => {
		return routeId === route.path;
	});
}

export default ROUTES;
