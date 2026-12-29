import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	canAccessPrescriptions,
	matchesPrescription,
	prescriptionSession,
	samePrescriptionScope
} from '$lib/utils/prescriptions';
import {
	PrescriptionPageSchema,
	PrescriptionItemSchema,
	PrescribingContextSchema,
	PrescriptionCataloguePageSchema,
	PrescriptionCatalogueItemSchema,
	PrescribingOptionsSchema
} from '$lib/validators/prescriptions';
import { prescriptions } from './fetch-key-factory';
function useRead<T>(
	scope: () => PrescriptionScope,
	kind: 'list' | 'detail' | 'context',
	schema: z.ZodType<T>,
	matches: (data: T, scope: PrescriptionScope) => boolean,
	params: () => object,
	uid: () => string,
	enabled: () => boolean
) {
	return createQuery(() => {
		const context = { ...scope() },
			session = prescriptionSession(stores),
			id = uid();
		const meta = prescriptions.read(context, kind, { ...params() }, id);
		const allowed = () =>
			enabled() &&
			session === prescriptionSession(stores) &&
			samePrescriptionScope(context, scope()) &&
			id === uid() &&
			canAccessPrescriptions(stores, context) &&
			(kind !== 'context' ||
				(stores.PermissionStore.can(PERMISSIONS.PATIENTS_READ) &&
					stores.PermissionStore.can(PERMISSIONS.ALLERGIES_READ)));
		return {
			queryKey: meta.keys(session),
			meta,
			enabled: browser && allowed(),
			retry: false,
			notifyOnChangeProps: 'all',
			staleTime: kind === 'context' ? 0 : 30_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your prescribing access or session changed.');
				const response = (
					await server.get<CarivaServerResp<T, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				const data = schema.parse(response.data);
				if (!allowed() || !matches(data, context))
					throw new Error('Prescription information does not match this encounter session.');
				return { ...response, data, receivedAt: Date.now() };
			}
		};
	});
}
export function usePrescriptions(
	scope: () => PrescriptionScope,
	params: () => object = () => ({ limit: 10, offset: 0 }),
	enabled: () => boolean = () => true
) {
	return useRead(
		scope,
		'list',
		PrescriptionPageSchema,
		(data, s) => data.items.every((i) => matchesPrescription(i, s)),
		params,
		() => '',
		enabled
	);
}
export function usePrescription(
	scope: () => PrescriptionScope,
	uid: () => string,
	enabled: () => boolean
) {
	return useRead(
		scope,
		'detail',
		PrescriptionItemSchema,
		(data, s) => data.uid === uid() && matchesPrescription(data, s),
		() => ({}),
		uid,
		() => !!uid() && enabled()
	);
}
export function usePrescribingContext(scope: () => PrescriptionScope, enabled: () => boolean) {
	return useRead(
		scope,
		'context',
		PrescribingContextSchema,
		(data, s) => data.patient_uid === s.patientUid,
		() => ({}),
		() => '',
		enabled
	);
}
function useCatalogue<T>(
	kind: 'list' | 'detail' | 'options',
	schema: z.ZodType<T>,
	params: () => object,
	uid: () => string,
	enabled: () => boolean,
	matches: (data: T) => boolean = () => true
) {
	return createQuery(() => {
		const tenant = stores.AppStore.currentTenant.uid ?? '',
			session = prescriptionSession(stores),
			id = uid();
		const meta = prescriptions.catalogue(tenant, session, kind, { ...params() }, id);
		const allowed = () =>
			enabled() &&
			!!session &&
			tenant === stores.AppStore.currentTenant.uid &&
			session === prescriptionSession(stores) &&
			id === uid() &&
			stores.PermissionStore.can(PERMISSIONS.PRESCRIPTIONS_READ);
		return {
			queryKey: meta.keys(),
			meta,
			enabled: browser && allowed(),
			retry: false,
			notifyOnChangeProps: 'all',
			staleTime: 60_000,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Medication catalogue access changed.');
				const response = (
					await server.get<CarivaServerResp<T, OffsetPagination>>(meta.path, {
						params: meta.params,
						signal
					})
				).data;
				const data = schema.parse(response.data);
				if (!allowed() || !matches(data))
					throw new Error(
						'Medication catalogue response does not match this selection or session.'
					);
				return { ...response, data, requestParams: meta.params };
			}
		};
	});
}
export function useMedicationCatalogue(params: () => object, enabled: () => boolean) {
	return useCatalogue(
		'list',
		PrescriptionCataloguePageSchema,
		params,
		() => '',
		enabled,
		(data) => data.items.every((item) => item.is_active && item.is_selectable)
	);
}
export function useMedicationOptions(enabled: () => boolean) {
	return useCatalogue(
		'options',
		PrescribingOptionsSchema,
		() => ({}),
		() => '',
		enabled
	);
}
export function useMedication(uid: () => string, enabled: () => boolean) {
	return useCatalogue(
		'detail',
		PrescriptionCatalogueItemSchema,
		() => ({}),
		uid,
		() => !!uid() && enabled(),
		(data) => data.uid === uid()
	);
}
