import { compile } from 'svelte/compiler';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { beforeEach, expect, it, vi } from 'vitest';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import { useDiagnoses, useDiagnosisCodes } from './use-diagnoses';
import { diagnoses } from './fetch-key-factory';
import { diagnosisSession, diagnosisPatch, canActOnDiagnosis } from '$lib/utils/diagnoses';
import { mutateDiagnosis } from '$lib/requests/diagnoses';
import { DiagnosisSchema, DiagnosisUpdateSchema } from '$lib/validators/diagnoses';
const state = vi.hoisted(() => ({
	actor: 'actor-a',
	session: 0,
	tenant: 'tenant-a',
	branch: 'branch-a',
	permissions: [] as string[],
	scope: {} as DiagnosisScope,
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('@tanstack/svelte-query', () => ({
	createQuery: (factory: () => unknown) => {
		state.options = factory();
		return {};
	}
}));
vi.mock('$lib/store/index.svelte', () => ({
	stores: {
		AppStore: {
			currentTenant: {
				get uid() {
					return state.tenant;
				}
			}
		},
		AuthStore: {
			get sessionKey() {
				return `${state.actor}:${state.session}`;
			},
			get accessToken() {
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: state.actor, tenant_uid: state.tenant, branch_uid: state.branch } })).toString('base64url')}.signature`;
			},
			user: {
				branch_assignments: [
					{ branch: { uid: 'branch-a', name: 'Main', is_active: true, timezone: 'Africa/Lagos' } }
				]
			}
		},
		PermissionStore: { can: (permission: string) => state.permissions.includes(permission) }
	}
}));
type Options = {
	enabled: boolean;
	queryKey: readonly unknown[];
	queryFn: (arg: { signal: AbortSignal }) => Promise<unknown>;
};
const codeUid = '8186b124-f8f4-41df-90c8-f8260d039fc1';
const payload: CreateDiagnosis = {
	code_uid: codeUid,
	code_version: '2026-01',
	clinical_status: 'active',
	verification_status: 'provisional',
	priority: 'secondary',
	supporting_notes: null
};
function item(changes: Partial<DiagnosisItem> = {}): DiagnosisItem {
	return {
		uid: '8186b124-f8f4-41df-90c8-f8260d039fc2',
		tenant_uid: 'tenant-a',
		branch_uid: 'branch-a',
		encounter_uid: 'encounter-a',
		source_encounter_uid: 'encounter-a',
		patient_uid: 'patient-a',
		patient_tenant_link_uid: 'link-a',
		...payload,
		priority: 'secondary',
		code: '6B00',
		display: 'Generalised anxiety disorder',
		system: 'http://id.who.int/icd/release/11/mms',
		source_uri: 'http://id.who.int/icd/release/11/2026-01/mms/example',
		author_uid: 'actor-a',
		created_at: '2026-12-03T12:00:00Z',
		updated_at: '2026-12-03T12:00:00Z',
		revision: 1,
		encounter_diagnosis_uid: 'relationship-a',
		relationship_revision: 1,
		allowed_actions: ['update', 'entered_in_error'],
		supporting_notes: null,
		...changes
	};
}
function options() {
	useDiagnoses(() => state.scope);
	return state.options as Options;
}
const signal = () => ({ signal: new AbortController().signal });
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		actor: 'actor-a',
		session: 0,
		tenant: 'tenant-a',
		branch: 'branch-a',
		permissions: [
			PERMISSIONS.ENCOUNTERS_READ,
			PERMISSIONS.DIAGNOSES_READ,
			PERMISSIONS.DIAGNOSES_CREATE,
			PERMISSIONS.DIAGNOSES_UPDATE
		],
		scope: {
			tenantUid: 'tenant-a',
			branchUid: 'branch-a',
			encounterUid: 'encounter-a',
			patientUid: 'patient-a',
			linkUid: 'link-a'
		}
	});
});
it('does not fetch diagnoses without the clinical read permission', async () => {
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ];
	const query = options();
	expect(query.enabled).toBe(false);
	await expect(query.queryFn(signal())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
});
it.each([
	'tenant_uid',
	'branch_uid',
	'encounter_uid',
	'source_encounter_uid',
	'patient_uid',
	'patient_tenant_link_uid'
] as const)('rejects a list response with a foreign %s', async (field) => {
	vi.mocked(server.get).mockResolvedValue({ data: { data: [item({ [field]: 'foreign' })] } });
	await expect(options().queryFn(signal())).rejects.toThrow('authorized encounter');
});
it('rejects a response arriving after session replacement', async () => {
	const query = options();
	vi.mocked(server.get).mockImplementation(async () => {
		state.session++;
		return { data: { data: [item()] } };
	});
	await expect(query.queryFn(signal())).rejects.toThrow('authorized encounter');
});
it('separates cached pages, viewers and patient scopes', () => {
	const first = diagnoses
		.list(state.scope, { limit: 10, offset: 0 })
		.keys(diagnosisSession(stores));
	expect(
		diagnoses.list(state.scope, { limit: 10, offset: 10 }).keys(diagnosisSession(stores))
	).not.toEqual(first);
	state.session++;
	expect(
		diagnoses.list(state.scope, { limit: 10, offset: 0 }).keys(diagnosisSession(stores))
	).not.toEqual(first);
	expect(diagnoses.all({ ...state.scope, patientUid: 'other' })).not.toEqual(
		diagnoses.all(state.scope)
	);
});
it('gates catalog reads independently and keeps pagination parameters', async () => {
	useDiagnosisCodes(
		() => ({ search: 'anxiety', limit: 20, offset: 20 }),
		() => true
	);
	const query = state.options as Options;
	vi.mocked(server.get).mockResolvedValue({ data: { data: [], meta: { total: 0 } } });
	await query.queryFn(signal());
	expect(server.get).toHaveBeenCalledWith(
		'/diagnosis-codes',
		expect.objectContaining({
			params: { search: 'anxiety', limit: 20, offset: 20, selectable_only: true }
		})
	);
	state.permissions = [];
	await expect(query.queryFn(signal())).rejects.toThrow('access');
});
it('records an explicit status and version with the supplied retry key', async () => {
	vi.mocked(server.post).mockResolvedValue({ data: { data: item() } });
	const key = crypto.randomUUID();
	await mutateDiagnosis(
		state.scope,
		{ operation: 'create', payload, key },
		diagnosisSession(stores)
	);
	expect(server.post).toHaveBeenCalledWith(
		'/encounters/branch/branch-a/encounter-a/diagnoses',
		payload,
		{ headers: { 'Idempotency-Key': key } }
	);
	expect(server.patch).not.toHaveBeenCalled();
});
it('allows an authorized edit of another author while preserving original authorship', async () => {
	const original = item({ author_uid: 'another-clinician' });
	const saved = { ...original, verification_status: 'confirmed' as const, revision: 2 };
	vi.mocked(server.patch).mockResolvedValue({
		data: { data: { diagnosis: saved, affected_relationships: [] } }
	});
	expect(canActOnDiagnosis(stores, state.scope, original, 'update')).toBe(true);
	expect(
		await mutateDiagnosis(
			state.scope,
			{
				operation: 'update',
				diagnosis: original,
				payload: {
					expected_revision: 1,
					expected_relationship_revision: 1,
					verification_status: 'confirmed'
				}
			},
			diagnosisSession(stores)
		)
	).toEqual(saved);
});
it('rejects a write response that changes the original author', async () => {
	const original = item({ author_uid: 'another-clinician' });
	vi.mocked(server.patch).mockResolvedValue({
		data: { data: { diagnosis: item(), affected_relationships: [] } }
	});
	await expect(
		mutateDiagnosis(
			state.scope,
			{
				operation: 'update',
				diagnosis: original,
				payload: { expected_revision: 1, expected_relationship_revision: 1 }
			},
			diagnosisSession(stores)
		)
	).rejects.toThrow('receipt');
});
it('does not submit an empty correction reason or edit a corrected entry', async () => {
	const original = item();
	await expect(
		mutateDiagnosis(
			state.scope,
			{
				operation: 'entered_in_error',
				diagnosis: original,
				payload: { expected_revision: 1, expected_relationship_revision: 1, reason: '  ' }
			},
			diagnosisSession(stores)
		)
	).rejects.toThrow();
	expect(server.post).not.toHaveBeenCalled();
	expect(
		canActOnDiagnosis(
			stores,
			state.scope,
			item({ verification_status: 'entered-in-error' }),
			'update'
		)
	).toBe(false);
});
it('omits unchanged fields and sends both primary replacement revisions', () => {
	const original = item();
	const primary = item({
		uid: '8186b124-f8f4-41df-90c8-f8260d039fc3',
		priority: 'primary',
		revision: 4,
		relationship_revision: 7
	});
	const patch = diagnosisPatch({ ...payload, priority: 'primary' }, original, primary);
	expect(patch).toEqual({
		expected_revision: 1,
		expected_relationship_revision: 1,
		priority: 'primary',
		replace_primary: {
			diagnosis_uid: primary.uid,
			expected_revision: 4,
			expected_relationship_revision: 7
		}
	});
	expect(diagnosisPatch(payload, original)).toEqual({
		expected_revision: 1,
		expected_relationship_revision: 1
	});
});
it('requires terminology UID/version together and never accepts null statuses', () => {
	expect(
		DiagnosisUpdateSchema.safeParse({
			expected_revision: 1,
			expected_relationship_revision: 1,
			code_uid: codeUid
		}).success
	).toBe(false);
	expect(
		DiagnosisUpdateSchema.safeParse({
			expected_revision: 1,
			expected_relationship_revision: 1,
			clinical_status: null
		}).success
	).toBe(false);
	expect(
		DiagnosisSchema.safeParse({ ...payload, verification_status: 'entered-in-error' }).success
	).toBe(false);
	expect(
		DiagnosisUpdateSchema.safeParse({
			expected_revision: 1,
			expected_relationship_revision: 1,
			supporting_notes: null
		}).success
	).toBe(true);
});

it.each(['diagnosis-modal', 'diagnosis-form', 'correction-form', 'diagnoses-list'])(
	'compiles %s to runnable JavaScript',
	(name) => {
		const filename = `src/lib/components/diagnoses/${name}.svelte`;
		const result = compile(readFileSync(filename, 'utf8'), {
			filename,
			generate: 'client',
			runes: true
		});
		expect(result.warnings).toEqual([]);
		expect(() =>
			execFileSync(process.execPath, ['--check', '--input-type=module'], { input: result.js.code })
		).not.toThrow();
	}
);
