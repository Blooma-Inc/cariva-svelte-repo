import { AUTH, USER } from '$lib/constants/api';

export const user = {
	getUserProfile(session = '') {
		return {
			path: USER.PROFILE,
			keys: () => [AUTH.CURRENT_USER, USER.PROFILE, session] as const
		};
	}
};
