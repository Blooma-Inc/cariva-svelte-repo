import { AUTH } from '$lib/constants/api';

export const auth = {
	getCurrentUser(session = '') {
		return {
			path: AUTH.CURRENT_USER,
			keys: () => [AUTH.CURRENT_USER, session] as const
		};
	}
};
