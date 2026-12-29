import { beforeEach, expect, it, vi } from 'vitest';
import server from '$lib/requests';
import { ids, uid } from '$lib/components/admissions/tests/fixtures';
import { record } from '$lib/components/doses/tests/fixtures';
import { mutateDose } from './doses';

const access = vi.hoisted(() => ({ record: true, correct: true, session: 'session-a' }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('$lib/store/index.svelte', () => ({ stores: {} }));
vi.mock('$lib/utils/clinical-notes', () => ({
	noteActor: () => '8186b124-f8f4-41df-90c8-000000000003'
}));
vi.mock('$lib/utils/doses', async (original) => ({
	...(await original<typeof import('$lib/utils/doses')>()),
	doseSession: () => access.session,
	canRecordDoses: () => access.record,
	canCorrectDose: () => access.correct
}));
const scope = { tenantUid: ids.tenant, branchUid: ids.branch };
const payload: RecordDosePayload = {
	expected_prescription_revision: 3,
	scheduled_for: '2026-12-28T05:00:00Z',
	outcome: 'given',
	occurred_at: '2026-12-28T05:05:00.000Z',
	dose_value: '2',
	dose_unit: 'tablet',
	route: 'oral',
	reason_code: null,
	note: null,
	allergies_acknowledged: false,
	allergy_list_revision: 1
};
const give = {
	operation: 'record' as const,
	key: uid(99),
	encounterUid: ids.stay,
	prescriptionUid: uid(70),
	payload
};
const correct = (replacement: RecordDosePayload | null) => ({
	operation: 'correct' as const,
	key: uid(98),
	item: record(),
	payload: { expected_revision: 1, reason: 'Wrong dose', replacement }
});
const wrong = record({ status: 'entered_in_error', revision: 2, allowed_actions: [] });
const reply = (data: unknown) => ({ data: { data } });
const base = `/encounters/branch/${ids.branch}/${ids.stay}`;

beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { record: true, correct: true, session: 'session-a' });
});

it('records a dose with the attempt key', async () => {
	vi.mocked(server.post).mockResolvedValue(reply({ item: record(), replayed: false }));
	await expect(mutateDose(scope, give, 'session-a')).resolves.toMatchObject({ uid: uid(60) });
	expect(server.post).toHaveBeenCalledWith(
		`${base}/prescriptions/${uid(70)}/administrations`,
		payload,
		{ headers: { 'Idempotency-Key': uid(99) } }
	);
});
it.each([
	{ prescription_uid: uid(71) },
	{ performer_uid: uid(7) },
	{ outcome: 'missed' },
	{ dose_value: '1' },
	{ scheduled_for: null },
	{ occurred_at: '2026-12-28T06:05:00Z' },
	{ status: 'entered_in_error' }
])('does not trust a saved dose that differs: %o', async (over) => {
	vi.mocked(server.post).mockResolvedValue(reply({ item: record(over) }));
	await expect(mutateDose(scope, give, 'session-a')).rejects.toThrow('could not be checked');
});
it('corrects an entry and checks both records', async () => {
	vi.mocked(server.post).mockResolvedValue(
		reply({ item: wrong, replacement: record({ uid: uid(61) }) })
	);
	await expect(mutateDose(scope, correct(payload), 'session-a')).resolves.toMatchObject({
		status: 'entered_in_error'
	});
	expect(vi.mocked(server.post).mock.calls[0][0]).toBe(
		`${base}/medication-administrations/${uid(60)}/correct`
	);
	vi.mocked(server.post).mockResolvedValue(reply({ item: wrong, replacement: null }));
	await expect(mutateDose(scope, correct(payload), 'session-a')).rejects.toThrow();
	await expect(mutateDose(scope, correct(null), 'session-a')).resolves.toBeTruthy();
});
it('corrects a dose from the visit before admission on that visit', async () => {
	const visit = { encounter_uid: ids.visit, admission_uid: null };
	vi.mocked(server.post).mockResolvedValue(reply({ item: { ...wrong, ...visit } }));
	await mutateDose(scope, { ...correct(null), item: record(visit) }, 'session-a');
	expect(vi.mocked(server.post).mock.calls[0][0]).toBe(
		`/encounters/branch/${ids.branch}/${ids.visit}/medication-administrations/${uid(60)}/correct`
	);
});
it('sends nothing without permission, and nothing the contract does not know', async () => {
	access.record = false;
	await expect(mutateDose(scope, give, 'session-a')).rejects.toThrow('access');
	await expect(mutateDose(scope, correct(payload), 'session-a')).rejects.toThrow('access');
	Object.assign(access, { record: true, correct: false });
	await expect(mutateDose(scope, correct(null), 'session-a')).rejects.toThrow('access');
	await expect(
		mutateDose(
			scope,
			{ ...give, payload: { ...payload, extra: 1 } as RecordDosePayload },
			'session-a'
		)
	).rejects.toThrow();
	expect(server.post).not.toHaveBeenCalled();
});
