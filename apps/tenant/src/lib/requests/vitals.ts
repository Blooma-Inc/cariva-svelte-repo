import { z } from 'zod';
import { stores } from '$lib/store/index.svelte';
import { vitals } from '$lib/hooks/vitals/fetch-key-factory';
import { canAccessVitals, matchesVitals, vitalsSession } from '$lib/utils/vitals';
import server from './index';

export async function recordVitals(
	scope: VitalsScope,
	payload: RecordVitalsPayload,
	idempotencyKey: string,
	session: string
) {
	const context = { ...scope };
	const allowed = () =>
		!!session && session === vitalsSession(stores) && canAccessVitals(stores, context, 'create');
	if (!allowed()) throw new Error('Your vitals access or encounter session changed.');
	if (!z.uuid().safeParse(idempotencyKey).success)
		throw new Error('A valid vitals retry key is required.');
	const meta = vitals.read(context, 'list');
	const response = (
		await server.post<CarivaServerResp<VitalsItem>>(meta.path, payload, {
			headers: { 'Idempotency-Key': idempotencyKey }
		})
	).data;
	if (!allowed() || !matchesVitals(response.data, context))
		throw new Error('Vitals data does not match this encounter session.');
	return response;
}
