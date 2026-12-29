import { browser } from '$app/environment';
import { createQuery } from '@tanstack/svelte-query';
import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { AllergyPageSchema } from '$lib/validators/allergies';
import { DoseRecordSchema } from '$lib/validators/doses';
import { PrescriptionItemSchema } from '$lib/validators/prescriptions';
import { canReadAllergies } from '$lib/utils/allergies';
import { canReadDoseRecords, doseSession } from '$lib/utils/doses';
import { canReadEncounters } from '$lib/utils/encounter-workspace';
import { PERMISSIONS } from '$lib/configs/permissions';
import { doses } from './fetch-key-factory';

function useDoseRead<T>(
	metaFor: () => { path: string; params?: object; keys: () => readonly unknown[] },
	enabled: () => boolean,
	read: (data: unknown) => T | null
) {
	return createQuery(() => {
		const meta = metaFor();
		const session = doseSession(stores);
		const allowed = () => !!session && session === doseSession(stores) && enabled();
		return {
			queryKey: [...meta.keys(), session],
			meta,
			enabled: browser && allowed(),
			retry: false,
			notifyOnChangeProps: 'all',
			staleTime: 0,
			queryFn: async ({ signal }) => {
				if (!allowed()) throw new Error('Your medication access or session changed.');
				const response = await server.get<CarivaServerResp<unknown>>(meta.path, {
					params: meta.params,
					signal
				});
				const data = read(response.data.data);
				if (!allowed() || data === null)
					throw new Error('This information does not match your session.');
				return data;
			}
		};
	});
}

export function useDoseAllergies(
	scope: () => DoseScope,
	patient: () => string,
	revision: () => number | null = () => null,
	enabled: () => boolean = () => true
) {
	return useDoseRead(
		() => doses.allergies(scope(), patient(), revision()),
		() => canReadAllergies(stores) && !!patient() && enabled(),
		(data) => {
			const result = AllergyPageSchema.parse(data);
			return result.items.every(
				(item) => item.tenant_uid === scope().tenantUid && item.patient_uid === patient()
			)
				? result
				: null;
		}
	);
}

export function useDoseOrder(
	scope: () => DoseScope,
	order: () => { patient: string; encounter: string; prescription: string }
) {
	return useDoseRead(
		() => doses.order(scope(), order().encounter, order().prescription),
		() =>
			canReadEncounters(stores, scope().branchUid) &&
			stores.PermissionStore.can(PERMISSIONS.PRESCRIPTIONS_READ),
		(data) => {
			const item: PrescriptionItem = PrescriptionItemSchema.parse(data);
			return item.uid === order().prescription &&
				item.tenant_uid === scope().tenantUid &&
				item.patient_uid === order().patient &&
				item.source_encounter_uid === order().encounter
				? item
				: null;
		}
	);
}

export function useDoseRecords(
	scope: () => DoseScope,
	order: () => { encounter: string; prescription: string },
	enabled: () => boolean = () => true
) {
	return useDoseRead(
		() => doses.records(scope(), order().encounter, { prescription_uid: order().prescription }),
		() => canReadDoseRecords(stores, scope()) && enabled(),
		(data) => z.array(DoseRecordSchema).parse(data)
	);
}
