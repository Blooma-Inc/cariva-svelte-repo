import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { appointments } from './fetch-key-factory';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import { refreshAppointmentViews } from './refresh-appointment-views';
const period = { period_start: '2030-01-01T00:00:00Z', period_end: '2030-01-02T00:00:00Z' };
describe('appointment view refresh', () => {
	it('invalidates every appointment view in the affected branch', async () => {
		const client = new QueryClient();
		const keys = [
			appointments.list('tenant-a', 'branch-a', { ...period, limit: 10, offset: 0 }).keys(),
			appointments.day('tenant-a', 'branch-a', period).keys(),
			appointments.week('tenant-a', 'branch-a', period).keys(),
			appointments.month('tenant-a', 'branch-a', period).keys(),
			appointments.summary('tenant-a', 'branch-a', { date: '2030-01-01' }).keys(),
			appointments.detail('tenant-a', 'branch-a', 'appointment-a').keys()
		];
		const other = appointments.month('tenant-a', 'branch-b', period).keys();
		for (const key of [...keys, other]) client.setQueryData([...key, 'viewer-a'], {});
		await refreshAppointmentViews(client, 'tenant-a', 'branch-a');
		expect(keys.every((key) => client.getQueryState([...key, 'viewer-a'])?.isInvalidated)).toBe(
			true
		);
		expect(client.getQueryState([...other, 'viewer-a'])?.isInvalidated).toBe(false);
		client.clear();
	});
	it('refreshes encounter histories after encounter creation while preserving other branch caches', async () => {
		const client = new QueryClient();
		const key = encounters
			.getPatientEncounters('tenant-a', 'branch-a', 'patient-a', { limit: 10, offset: 10 })
			.keys();
		const other = encounters.getPatientEncounters('tenant-a', 'branch-b', 'patient-a').keys();
		client.setQueryData(key, {});
		client.setQueryData(other, {});
		await refreshAppointmentViews(client, 'tenant-a', 'branch-a', true);
		expect(client.getQueryState(key)?.isInvalidated).toBe(true);
		expect(client.getQueryState(other)?.isInvalidated).toBe(false);
		client.clear();
	});
	it('keeps encounter caches fresh for attendance-only actions', async () => {
		const client = new QueryClient();
		const key = encounters.getPatientEncounters('tenant-a', 'branch-a', 'patient-a').keys();
		client.setQueryData(key, {});
		await refreshAppointmentViews(client, 'tenant-a', 'branch-a');
		expect(client.getQueryState(key)?.isInvalidated).toBe(false);
		client.clear();
	});
});
