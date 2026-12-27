import { beforeEach, expect, it, vi } from 'vitest';
import server from '$lib/requests';
import { AdmissionChangedError } from '$lib/utils/admissions';
import { mutateAdmission } from './admissions';

const uid = (n: number) => `8186b124-f8f4-41df-90c8-${String(n).padStart(12, '0')}`;
const access = vi.hoisted(() => ({ allowed: true, session: 'session-a' }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('$lib/store/index.svelte', () => ({ stores: {} }));
vi.mock('$lib/utils/clinical-notes', () => ({ noteActor: () => 'actor-a' }));
vi.mock('$lib/utils/admissions', async (original) => ({
	...(await original<typeof import('$lib/utils/admissions')>()),
	admissionSession: () => access.session,
	canAccessAdmissions: () => access.allowed,
	canActOnAdmission: () => access.allowed
}));
const scope = { tenantUid: 'tenant-a', branchUid: 'branch-a' };
const payload: CreateAdmissionPayload = {
	patient_uid: uid(1),
	source: 'outpatient',
	attending_uid: null,
	reason_for_admission: 'Severe malaria',
	source_encounter_uid: uid(2),
	bed_uid: null
};
const item = {
	uid: uid(9),
	tenant_uid: 'tenant-a',
	branch_uid: 'branch-a',
	patient_uid: uid(1),
	encounter_uid: uid(3),
	encounter_no: 'ENC/2026/000140',
	source_encounter_uid: uid(2),
	admission_no: 'ADM/2026/0010',
	status: 'admitted',
	source: 'outpatient',
	reason_for_admission: 'Severe malaria',
	admitted_at: '2026-12-26T10:20:00Z',
	attending_uid: null,
	discharged_at: null,
	discharged_by_uid: null,
	discharge_disposition: null,
	allowed_actions: ['discharge']
};
const admit = { operation: 'admit' as const, key: uid(99), payload };
const discharge = {
	operation: 'discharge' as const,
	item,
	payload: { discharge_disposition: 'home' as const }
};
const ended = {
	...item,
	status: 'discharged',
	discharge_disposition: 'home',
	discharged_by_uid: 'actor-a',
	discharged_at: '2026-12-27T10:00:00Z'
};
const reply = (data: unknown) => ({ data: { data } });

beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(access, { allowed: true, session: 'session-a' });
});

it('admits with the visit, no bed and the attempt key', async () => {
	vi.mocked(server.post).mockResolvedValue(reply(item));
	await expect(mutateAdmission(scope, admit, 'session-a')).resolves.toMatchObject({ uid: uid(9) });
	expect(server.post).toHaveBeenCalledWith('/admissions/branch/branch-a', payload, {
		headers: { 'Idempotency-Key': uid(99) }
	});
});
it('accepts a replayed result without allowed_actions and with new server codes', async () => {
	const { allowed_actions: _actions, ...replayed } = item;
	expect(_actions).toHaveLength(1);
	vi.mocked(server.post).mockResolvedValue(
		reply({
			...replayed,
			current_bed: null,
			attending: { uid: 'x', display_name: 'A', extra: true }
		})
	);
	await expect(mutateAdmission(scope, admit, 'session-a')).resolves.toMatchObject({
		allowed_actions: []
	});
});
it.each([
	{ patient_uid: uid(5) },
	{ branch_uid: 'branch-b' },
	{ source_encounter_uid: null },
	{ attending_uid: uid(6) }
])('does not trust a saved record that differs: %o', async (change) => {
	vi.mocked(server.post).mockResolvedValue(reply({ ...item, ...change }));
	await expect(mutateAdmission(scope, admit, 'session-a')).rejects.toThrow('could not be checked');
});
it('sends nothing without access or with a value the API does not list', async () => {
	await expect(
		mutateAdmission(
			scope,
			{ ...admit, payload: { ...payload, source: 'walk_in' as AdmissionSource } },
			'session-a'
		)
	).rejects.toThrow();
	access.allowed = false;
	await expect(mutateAdmission(scope, admit, 'session-a')).rejects.toThrow('access');
	expect(server.post).not.toHaveBeenCalled();
});
it('discharges with the outcome only', async () => {
	vi.mocked(server.post).mockResolvedValue(reply(ended));
	await expect(mutateAdmission(scope, discharge, 'session-a')).resolves.toMatchObject({
		status: 'discharged'
	});
	expect(server.post).toHaveBeenCalledWith(`/admissions/branch/branch-a/${uid(9)}/discharge`, {
		discharge_disposition: 'home'
	});
	expect(server.get).not.toHaveBeenCalled();
});
it('checks the stay before repeating an unconfirmed discharge', async () => {
	vi.mocked(server.get).mockResolvedValue(reply(ended));
	await expect(mutateAdmission(scope, discharge, 'session-a', true)).resolves.toMatchObject({
		status: 'discharged'
	});
	expect(server.post).not.toHaveBeenCalled();
	vi.mocked(server.get).mockResolvedValue(reply(item));
	vi.mocked(server.post).mockResolvedValue(reply(ended));
	await mutateAdmission(scope, discharge, 'session-a', true);
	expect(server.post).toHaveBeenCalledTimes(1);
});
it.each([{ discharged_by_uid: 'actor-b' }, { discharge_disposition: 'deceased' }])(
	'reports a stay that someone else ended: %o',
	async (change) => {
		vi.mocked(server.get).mockResolvedValue(reply({ ...ended, ...change }));
		await expect(mutateAdmission(scope, discharge, 'session-a', true)).rejects.toBeInstanceOf(
			AdmissionChangedError
		);
		expect(server.post).not.toHaveBeenCalled();
	}
);

const placed = {
	...item,
	current_bed: {
		assignment_uid: uid(30),
		bed_uid: uid(8),
		bed_label: 'Bed 4',
		ward_uid: uid(7),
		ward_name: 'Male ward',
		assigned_at: '2026-12-26T10:30:00Z'
	}
};
const bed = {
	operation: 'bed' as const,
	key: uid(98),
	item,
	payload: { bed_uid: uid(8), expected_assignment_uid: null }
};
const release = {
	operation: 'release' as const,
	key: uid(97),
	item: placed,
	payload: { expected_assignment_uid: uid(30), reason: 'Wrong bed chosen' }
};
it('assigns a bed with the expected assignment and the attempt key', async () => {
	vi.mocked(server.post).mockResolvedValue(reply(placed));
	await expect(mutateAdmission(scope, bed, 'session-a')).resolves.toMatchObject({ uid: uid(9) });
	expect(server.post).toHaveBeenCalledWith(
		`/admissions/branch/branch-a/${uid(9)}/bed`,
		{ bed_uid: uid(8), expected_assignment_uid: null },
		{ headers: { 'Idempotency-Key': uid(98) } }
	);
});
it('releases a bed with a reason', async () => {
	vi.mocked(server.post).mockResolvedValue(reply({ ...item, current_bed: null }));
	await mutateAdmission(scope, release, 'session-a');
	expect(server.post).toHaveBeenCalledWith(
		`/admissions/branch/branch-a/${uid(9)}/bed/release`,
		{ expected_assignment_uid: uid(30), reason: 'Wrong bed chosen' },
		{ headers: { 'Idempotency-Key': uid(97) } }
	);
});
it.each([
	[bed, { ...placed, current_bed: { ...placed.current_bed, bed_uid: uid(6) } }],
	[bed, { ...item, current_bed: null }],
	[release, placed]
])('does not trust a bed change that was not saved as asked', async (attempt, saved) => {
	vi.mocked(server.post).mockResolvedValue(reply(saved));
	await expect(mutateAdmission(scope, attempt, 'session-a')).rejects.toThrow(
		'could not be checked'
	);
});
it('refuses an empty reason before sending', async () => {
	await expect(
		mutateAdmission(
			scope,
			{ ...release, payload: { ...release.payload, reason: '  ' } },
			'session-a'
		)
	).rejects.toThrow();
	expect(server.post).not.toHaveBeenCalled();
});
