import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageLoad } from './$types';
export const load: PageLoad = ({ params, url }) => {
	const search = new URLSearchParams(url.search);
	search.set('tab', 'encounters');
	redirect(307, `${resolve('/(protected)/patients/[id]', { id: params.id })}?${search}`);
};
