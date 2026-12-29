import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
import { PERMISSIONS, roundPermissions } from './permissions';
import ROUTES from './routes.svelte';
import UserRoundPenIcon from '@lucide/svelte/icons/user-round-pen';
import UsersIcon from '@lucide/svelte/icons/users';
import ShieldUserIcon from '@lucide/svelte/icons/shield-user';
import HospitalIcon from '@lucide/svelte/icons/hospital';
import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
import FlaskConicalIcon from '@lucide/svelte/icons/flask-conical';
import ClipboardCheckIcon from '@lucide/svelte/icons/clipboard-check';
import BedSingleIcon from '@lucide/svelte/icons/bed-single';
import BedDoubleIcon from '@lucide/svelte/icons/bed-double';
import PillIcon from '@lucide/svelte/icons/pill';

const ALL_MENU_ITEMS: MenuItem[] = [
	{
		title: ROUTES.DASHBOARD.title,
		url: ROUTES.DASHBOARD.resolve(),
		requiredPermission: ROUTES.DASHBOARD.requiredPermission,
		icon: LayoutDashboardIcon
	},
	{
		title: ROUTES.LABORATORY.title,
		url: ROUTES.LABORATORY.resolve(),
		requiredPermission: PERMISSIONS.LABORATORY_READ,
		icon: FlaskConicalIcon
	},
	{
		title: ROUTES.INVESTIGATIONS.title,
		url: ROUTES.INVESTIGATIONS.resolve(),
		requiredPermission: PERMISSIONS.INVESTIGATIONS_READ,
		icon: ClipboardCheckIcon
	},
	{
		title: ROUTES.APPOINTMENTS.title,
		url: ROUTES.APPOINTMENTS.resolve(),
		requiredPermission: ROUTES.APPOINTMENTS.requiredPermission,
		icon: CalendarDaysIcon
	},

	{
		title: ROUTES.BRANCHES.title,
		url: ROUTES.BRANCHES.resolve(),
		requiredPermission: ROUTES.BRANCHES.requiredPermission,
		icon: HospitalIcon
	},
	{
		title: ROUTES.HEALTHCARE_SERVICES.title,
		url: ROUTES.HEALTHCARE_SERVICES.resolve(),
		requiredPermission: ROUTES.HEALTHCARE_SERVICES.requiredPermission,
		icon: StethoscopeIcon
	},
	{
		title: ROUTES.STAFF.title,
		url: ROUTES.STAFF.resolve(),
		requiredPermission: ROUTES.STAFF.requiredPermission,
		icon: UsersIcon
	},
	{
		title: ROUTES.PATIENTS.title,
		url: ROUTES.PATIENTS.resolve(),
		requiredPermission: ROUTES.PATIENTS.requiredPermission,
		icon: ShieldUserIcon,
		submenu: [
			{ title: 'Patients', url: ROUTES.PATIENTS.resolve() },
			{
				title: 'Requests',
				url: ROUTES.PATIENT_REQUESTS.resolve(),
				requiredPermission: ROUTES.PATIENT_REQUESTS.requiredPermission
			}
		]
	},
	{
		title: ROUTES.ADMISSIONS.title,
		url: ROUTES.ADMISSIONS.resolve(),
		requiredPermission: ROUTES.ADMISSIONS.requiredPermission,
		icon: BedSingleIcon
	},
	{
		title: ROUTES.MEDICATION_ROUND.title,
		url: ROUTES.MEDICATION_ROUND.resolve(),
		requiredPermission: ROUTES.MEDICATION_ROUND.requiredPermission,
		icon: PillIcon
	},
	{
		title: ROUTES.WARDS.title,
		url: ROUTES.WARDS.resolve(),
		requiredPermission: ROUTES.WARDS.requiredPermission,
		icon: BedDoubleIcon
	}
];

export function getMenuForUser(permissions: Array<string>): MenuItem[] {
	return ALL_MENU_ITEMS.filter((item) => {
		if (
			item.url === ROUTES.LABORATORY.resolve() &&
			![PERMISSIONS.PATIENTS_READ, PERMISSIONS.INVESTIGATIONS_READ].every((permission) =>
				permissions.includes(permission)
			)
		)
			return false;
		if (
			item.url === ROUTES.INVESTIGATIONS.resolve() &&
			!permissions.includes(PERMISSIONS.PATIENTS_READ)
		)
			return false;
		if (
			item.url === ROUTES.MEDICATION_ROUND.resolve() &&
			!roundPermissions.every((permission) => permissions.includes(permission))
		)
			return false;
		if (item.requiredPermission) {
			return permissions.includes(item.requiredPermission);
		}

		return true;
	}).map((item) => ({
		...item,
		submenu: item.submenu?.filter(
			(child) => !child.requiredPermission || permissions.includes(child.requiredPermission)
		)
	}));
}

export const menuCommon: MenuItem[] = [
	{
		title: ROUTES.PROFILE.title,
		url: ROUTES.PROFILE.path,
		icon: UserRoundPenIcon
	}
];
