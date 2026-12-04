import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import {
	allergySession,
	canReadAllergies,
	matchesAllergy,
	sameAllergyScope
} from '$lib/utils/allergies';
import {
	AllergyPageSchema,
	AllergyItemSchema,
	AllergyEventItemSchema
} from '$lib/validators/allergies';
import { allergies } from './fetch-key-factory';

function useRead<T>(
	scope: () => AllergyScope,
	kind: 'list' | 'detail' | 'history' | 'reviews',
	schema: z.ZodType<T>,
	matches: (value: T, scope: AllergyScope, uid: string) => boolean,
	params: () => object,
	uid: () => string,
	enabled: () => boolean
) {
	return createQuery(() => {
		const context = { ...scope() },
			session = allergySession(stores),
			id = uid();
		const meta = allergies.read(context, kind, { ...params() }, id);
		const allowed = () =>
			enabled() &&
			session === allergySession(stores) &&
			sameAllergyScope(context, scope()) &&
			id === uid() &&
			canReadAllergies(stores, context);
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			staleTime: 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your allergy access or session changed.');
				const response = (
					await server.get<CarivaServerResp<T, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				const parsed = schema.parse(response.data);
				if (!allowed() || !matches(parsed, context, id))
					throw new Error('Allergy records do not match this patient session.');
				return { ...response, data: parsed };
			}
		};
	});
}
export function useAllergies(
	scope: () => AllergyScope,
	params: () => object = () => ({ limit: 10, offset: 0 }),
	enabled: () => boolean = () => true
) {
	return useRead(
		scope,
		'list',
		AllergyPageSchema,
		(page, s) =>
			page.items.every((i) => matchesAllergy(i, s)) &&
			(!page.summary.last_review || matchesAllergy(page.summary.last_review, s)),
		params,
		() => '',
		enabled
	);
}
export function useAllergyDetail(
	scope: () => AllergyScope,
	uid: () => string,
	enabled: () => boolean
) {
	return useRead(
		scope,
		'detail',
		AllergyItemSchema,
		(item, s, id) => item.uid === id && matchesAllergy(item, s),
		() => ({}),
		uid,
		() => !!uid() && enabled()
	);
}
export function useAllergyEvents(
	scope: () => AllergyScope,
	kind: 'history' | 'reviews',
	params: () => { encounter_uid?: string; limit: number; offset: number },
	uid: () => string = () => '',
	enabled: () => boolean = () => true
) {
	return useRead(
		scope,
		kind,
		z.array(AllergyEventItemSchema),
		(items, s, id) =>
			items.every(
				(i) =>
					matchesAllergy(i, s) &&
					(kind === 'history' ? i.allergy_uid === id : i.operation === 'review') &&
					(!params().encounter_uid || i.encounter_uid === params().encounter_uid)
			),
		params,
		uid,
		() => (kind === 'reviews' || !!uid()) && enabled()
	);
}
