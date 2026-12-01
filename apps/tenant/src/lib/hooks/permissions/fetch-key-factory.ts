import { PERMISSIONS, ROLES } from '$lib/constants/api';

export const permissions = {
	access(userUid: string) {
		return {
			path: PERMISSIONS.ACCESS.replace(':uid', userUid),
			keys: (session: string) => [ROLES.ALL, PERMISSIONS.ACCESS, session, userUid] as const
		};
	},
	patchOverrides(userUid: string) {
		return PERMISSIONS.PATCH_OVERRIDES.replace(':uid', userUid);
	},
	getPermissionsCatalog() {
		return {
			path: PERMISSIONS.CATALOG,
			keys: (session?: string) =>
				session ? ([PERMISSIONS.CATALOG, session] as const) : ([PERMISSIONS.CATALOG] as const)
		};
	},

	getMyPermissions() {
		return {
			path: PERMISSIONS.ME,
			keys: () => [ROLES.ALL, PERMISSIONS.ME] as const
		};
	},

	getUserPermissionsOverride(user_uid: string) {
		return {
			path: PERMISSIONS.OVERRIDE.concat(`/${user_uid}`),
			keys: () => [ROLES.ALL, user_uid] as const
		};
	}
};
