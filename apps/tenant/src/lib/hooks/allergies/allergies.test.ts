import { beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { compile } from 'svelte/compiler';
import server from '$lib/requests';
import { stores } from '$lib/store/index.svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { useAllergies, useAllergyEvents } from './use-allergies';
import { allergies } from './fetch-key-factory';
import { canReadAllergies, allergySession, allergyPatch } from '$lib/utils/allergies';
import { allergyPayload, mutateAllergy } from '$lib/requests/allergies';
import { UpdateAllergySchema, AllergyEventItemSchema } from '$lib/validators/allergies';
import { patientTab } from '$lib/utils/patient-profile';
const state = vi.hoisted(() => ({
	branch: '',
	tenant: '11111111-1111-4111-8111-000000000001',
	permissions: [] as string[],
	session: 'actor:1',
	options: null as unknown
}));
const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
const scope: AllergyEncounterScope = {
	tenantUid: id(1),
	patientUid: id(2),
	linkUid: id(3),
	branchUid: id(4),
	encounterUid: id(5)
};
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('jose', () => ({
	decodeJwt: () => ({
		user: {
			uid: 'actor',
			tenant_uid: '11111111-1111-4111-8111-000000000001',
			branch_uid: state.branch
		}
	})
}));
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
				return state.session;
			},
			accessToken: 'token',
			user: {
				branch_assignments: [
					{
						branch: {
							uid: '11111111-1111-4111-8111-000000000004',
							name: 'Main',
							is_active: true,
							timezone: 'Africa/Lagos'
						}
					}
				]
			}
		},
		PermissionStore: { can: (p: string) => state.permissions.includes(p) }
	}
}));
const payload: CreateAllergy = {
	substance: 'Amoxicillin',
	category: 'medication',
	clinical_status: 'active',
	verification_status: 'unconfirmed',
	criticality: 'unable-to-assess',
	expected_list_revision: 0
};
const summary: AllergySummary = {
	assessment_state: 'not_assessed',
	active_risk_count: 0,
	high_criticality_count: 0,
	unknown_criticality_count: 0,
	historical_count: 0,
	list_revision: 0,
	last_review: null,
	review_is_current: false
};
function item(changes: Partial<AllergyItem> = {}): AllergyItem {
	return {
		substance: payload.substance,
		category: payload.category,
		clinical_status: payload.clinical_status,
		verification_status: payload.verification_status,
		criticality: payload.criticality,
		uid: id(6),
		tenant_uid: scope.tenantUid,
		patient_uid: scope.patientUid,
		patient_tenant_link_uid: scope.linkUid,
		source_branch_uid: scope.branchUid,
		source_encounter_uid: scope.encounterUid,
		recorder_uid: id(7),
		recorder_name: 'Abiola Adesina',
		recorded_at: '2026-12-04T12:00:00Z',
		revision: 1,
		updated_by_uid: id(7),
		updated_by_name: 'Abiola Adesina',
		updated_at: '2026-12-04T12:00:00Z',
		...changes
	};
}
type Options = {
	enabled: boolean;
	queryFn: (p: { signal: AbortSignal }) => Promise<CarivaServerResp<AllergyPage>>;
};
function query() {
	useAllergies(() => scope);
	return state.options as Options;
}
const signal = () => ({ signal: new AbortController().signal });
beforeEach(() => {
	vi.resetAllMocks();
	state.branch = scope.branchUid;
	state.tenant = scope.tenantUid;
	state.session = 'actor:1';
	state.permissions = [
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.ALLERGIES_READ,
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.ALLERGIES_CREATE,
		PERMISSIONS.ALLERGIES_UPDATE,
		PERMISSIONS.ALLERGIES_REVIEW
	];
});
it('reads tenant-wide allergy history without a branch, encounter grant or administrative permission', async () => {
	state.branch = '';
	state.permissions = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.ALLERGIES_READ];
	vi.mocked(server.get).mockResolvedValue({ data: { data: { items: [], summary } } });
	expect(canReadAllergies(stores, scope)).toBe(true);
	expect(query().enabled).toBe(true);
	expect((await query().queryFn(signal())).data.summary.assessment_state).toBe('not_assessed');
});
it.each([PERMISSIONS.PATIENTS_READ, PERMISSIONS.ALLERGIES_READ])(
	'blocks requests missing %s',
	async (permission) => {
		state.permissions = state.permissions.filter((p) => p !== permission);
		const q = query();
		expect(q.enabled).toBe(false);
		await expect(q.queryFn(signal())).rejects.toThrow('access');
		expect(server.get).not.toHaveBeenCalled();
	}
);
it.each(['tenant_uid', 'patient_uid', 'patient_tenant_link_uid'] as const)(
	'rejects foreign %s on a returned item',
	async (field) => {
		vi.mocked(server.get).mockResolvedValue({
			data: { data: { items: [item({ [field]: id(99) })], summary } }
		});
		await expect(query().queryFn(signal())).rejects.toThrow('patient session');
	}
);
it('accepts original provenance in a different branch within the same patient', async () => {
	vi.mocked(server.get).mockResolvedValue({
		data: {
			data: { items: [item({ source_branch_uid: id(10), source_encounter_uid: id(11) })], summary }
		}
	});
	expect((await query().queryFn(signal())).data.items).toHaveLength(1);
});
it('rejects a late response after session replacement', async () => {
	const q = query();
	vi.mocked(server.get).mockImplementation(async () => {
		state.session = 'new-session';
		return { data: { data: { items: [], summary } } };
	});
	await expect(q.queryFn(signal())).rejects.toThrow('patient session');
});
it('separates patient, pagination and viewer cache keys', () => {
	const key = allergies.read(scope, 'list', { offset: 0 }).keys(allergySession(stores));
	expect(allergies.read(scope, 'list', { offset: 10 }).keys(allergySession(stores))).not.toEqual(
		key
	);
	expect(
		allergies
			.read({ ...scope, patientUid: id(99) }, 'list', { offset: 0 })
			.keys(allergySession(stores))
	).not.toEqual(key);
	state.session = 'other';
	expect(allergies.read(scope, 'list', { offset: 0 }).keys(allergySession(stores))).not.toEqual(
		key
	);
});
it('gates the patient allergy tab independently', () => {
	expect(patientTab('allergies', false, false, false, false, false)).toBe('demographics');
	expect(patientTab('allergies', false, false, false, false, true)).toBe('allergies');
});
it('omits unchanged fields and preserves explicit clearing with both revisions', () => {
	const original = item({
		notes: 'Previously recorded',
		information_source: 'Patient',
		onset_text: 'Childhood'
	});
	const patch = allergyPatch(
		{ ...payload, notes: null, information_source: null, onset_text: null },
		original,
		3,
		''
	);
	expect(patch).toEqual({
		expected_revision: 1,
		expected_list_revision: 3,
		notes: null,
		information_source: null,
		onset_text: null
	});
	expect(UpdateAllergySchema.parse(patch)).toEqual(patch);
});
it('requires a reason when status changes and blocks no-op updates', () => {
	expect(() =>
		allergyPayload({
			operation: 'update',
			item: item(),
			payload: { expected_revision: 1, expected_list_revision: 0, clinical_status: 'resolved' }
		})
	).toThrow('Explain');
	expect(() =>
		allergyPayload({
			operation: 'update',
			item: item(),
			payload: { expected_revision: 1, expected_list_revision: 0 }
		})
	).toThrow('no changes');
});
it('distinguishes reaction severity from risk criticality and retains unknown dates', () => {
	const parsed = allergyPayload({
		operation: 'create',
		key: crypto.randomUUID(),
		payload: {
			...payload,
			criticality: 'high',
			reactions: [{ manifestations: ['Rash'], severity: 'mild', occurred_on: null }]
		}
	});
	expect(parsed).toMatchObject({
		criticality: 'high',
		reactions: [{ severity: 'mild', occurred_on: null }]
	});
});
it('does not permit coded input or conflicting onset fields', () => {
	expect(() =>
		allergyPayload({
			operation: 'create',
			key: crypto.randomUUID(),
			payload: { ...payload, code: 'fake' } as CreateAllergy
		})
	).toThrow();
	expect(() =>
		allergyPayload({
			operation: 'create',
			key: crypto.randomUUID(),
			payload: { ...payload, onset_date: '2020-01-01', onset_text: 'Childhood' }
		})
	).toThrow('not both');
});
it('reads typed review snapshots for this encounter without guessing history keys', () => {
	const event: AllergyEventItem = {
		uid: id(20),
		tenant_uid: scope.tenantUid,
		patient_uid: scope.patientUid,
		patient_tenant_link_uid: scope.linkUid,
		branch_uid: scope.branchUid,
		encounter_uid: scope.encounterUid,
		allergy_uid: null,
		actor_uid: id(7),
		actor_name: 'Abiola Adesina',
		operation: 'review',
		finding: 'unable_to_ascertain',
		reviewed_list_revision: 1,
		list_revision: 1,
		recorded_at: '2026-12-04T12:00:00Z',
		snapshot: { finding: 'unable_to_ascertain', information_source: null, notes: null }
	};
	expect(AllergyEventItemSchema.parse(event)).toEqual(event);
	useAllergyEvents(
		() => scope,
		'reviews',
		() => ({ limit: 10, offset: 0, encounter_uid: scope.encounterUid })
	);
	expect((state.options as Options).enabled).toBe(true);
});
it('posts a UUID idempotency key and validates the mutation receipt', async () => {
	const key = crypto.randomUUID();
	vi.mocked(server.post).mockResolvedValue({
		data: {
			data: {
				item: item(),
				review: null,
				list_revision: 1,
				summary: {
					...summary,
					list_revision: 1,
					assessment_state: 'allergies_recorded',
					active_risk_count: 1
				},
				assessment_changed: true
			}
		}
	});
	const result = await mutateAllergy(
		scope,
		{ operation: 'create', key, payload },
		allergySession(stores)
	);
	expect(result.item?.substance).toBe('Amoxicillin');
	expect(server.post).toHaveBeenCalledWith(allergies.write(scope, 'create'), payload, {
		headers: { 'Idempotency-Key': key }
	});
});
it.each([
	'allergy-content',
	'allergy-modal',
	'correction-form',
	'date-field',
	'event-history',
	'patient-allergies',
	'review-form',
	'risk-form',
	'summary'
])('generates valid browser JavaScript for %s', (name) => {
	const filename = `src/lib/components/allergies/${name}.svelte`;
	const output = compile(readFileSync(filename, 'utf8'), { filename, generate: 'client' });
	expect(() =>
		execFileSync(process.execPath, ['--check', '--input-type=module'], { input: output.js.code })
	).not.toThrow();
});

it('blocks a selected tenant that differs from the authenticated tenant even when the scope matches it', () => {
	state.tenant = id(99);
	expect(canReadAllergies(stores, { ...scope, tenantUid: state.tenant })).toBe(false);
});
