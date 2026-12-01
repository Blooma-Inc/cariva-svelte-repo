import { queryOptions } from '@tanstack/svelte-query';
import { permissions } from './fetch-key-factory';
import { role } from '$lib/hooks/roles/fetch-key-factory';
import { staff } from '$lib/hooks/staff/fetch-key-factory';
import server from '$lib/requests';

export function permissionEditorQueries(session: string, userUid: string, canRead: () => boolean) {
	const person = staff.getStaff(userUid);
	const catalog = permissions.getPermissionsCatalog();
	const access = permissions.access(userUid);
	const roles = role.getRoles();
	function options<T>(meta: { path: string }, queryKey: readonly string[]) {
		return queryOptions({
			queryKey,
			meta,
			staleTime: 5 * 60 * 1000,
			queryFn: async ({ signal }) => {
				if (!canRead()) throw new Error('Permission editor access changed.');
				const response = await server.get<CarivaServerResp<T>>(meta.path, { signal });
				if (!canRead()) throw new Error('Permission editor access changed.');
				return response.data;
			}
		});
	}
	return {
		person: options<UserProfileItem>(person, person.keys(session)),
		catalog: options<PermissionItem[]>(catalog, catalog.keys(session)),
		access: options<UserAccessSummary>(access, access.keys(session)),
		roles: options<RoleItem[]>(roles, roles.keys(session))
	};
}
