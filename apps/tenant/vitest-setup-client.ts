import { tick } from 'svelte';
import { vi } from 'vitest';

vi.mock('$app/stores', async (original) => {
	const { writable } = await import('svelte/store');
	return {
		...(await original<typeof import('$app/stores')>()),
		page: writable({
			url: new URL(location.href),
			params: {},
			route: { id: null },
			status: 200,
			error: null,
			data: {},
			form: null,
			state: {}
		})
	};
});
vi.mock('$app/forms', async (original) => {
	const { page } = await import('$app/stores');
	const store = page as unknown as import('svelte/store').Writable<import('@sveltejs/kit').Page>;
	return {
		...(await original<typeof import('$app/forms')>()),
		applyAction: async (result: import('@sveltejs/kit').ActionResult) => {
			if (result.type === 'error' || result.type === 'redirect') return;
			store.update((value) => ({ ...value, form: null, status: result.status }));
			await tick();
			store.update((value) => ({ ...value, form: result.data }));
		}
	};
});
