import { beforeEach, expect, it, vi } from 'vitest';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	useInvestigations,
	useInvestigationCatalogue,
	useInvestigationDetail
} from './use-investigations';
import { investigations } from './fetch-key-factory';
import { investigationSession, canCancelInvestigation } from '$lib/utils/investigations';
import { mutateInvestigation } from '$lib/requests/investigations';
import { useInvestigationCollection } from './use-investigation-collection';
import { patientTab } from '$lib/utils/patient-profile';
import { InvestigationCancelSchema } from '$lib/validators/investigations';

const state = vi.hoisted(() => ({
	actor: 'actor-a',
	role: 'medical_officer',
	session: 0,
	tenant: 'tenant-a',
	branch: 'branch-a',
	permissions: [] as string[],
	scope: {} as InvestigationScope,
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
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
				role: {
					get code() {
						return state.role;
					}
				},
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
	queryFn: (arg: { signal: AbortSignal }) => Promise<unknown>;
};
const testUid = '8186b124-f8f4-41df-90c8-f8260d039fc1';
const catalogue: InvestigationCatalogueItem = {
	uid: testUid,
	revision: 2,
	is_active: true,
	is_selectable: true,
	is_shared: true,
	availability_uid: '8186b124-f8f4-41df-90c8-f8260d039fc2',
	availability_revision: 4,
	definition: {
		code: 'QA-TEXT',
		version: '1',
		display: 'Fictional test',
		category: { code: 'qa', display: 'QA' },
		specimen_required: false,
		components: [{ code: 'qa', display: 'QA', required: true, value_type: 'text' }]
	},
	approval: { kind: 'development_fixture', prepared_by: 'QA', source_reference: 'Synthetic test' }
};
const payload: InvestigationCreateOrder = {
	test_uid: testUid,
	test_version: '1',
	expected_catalogue_revision: 2,
	expected_availability_revision: 4,
	indication: 'Synthetic QA',
	priority: 'routine'
};
function item(changes: Partial<InvestigationOrderItem> = {}): InvestigationOrderItem {
	return {
		uid: '8186b124-f8f4-41df-90c8-f8260d039fc3',
		order_number: 'QA/1',
		tenant_uid: 'tenant-a',
		patient: { uid: 'patient-a', display_name: 'Fictional patient', patient_no: 'QA/1' },
		patient_tenant_link_uid: 'link-a',
		source_branch_uid: 'branch-a',
		source_branch_timezone: 'Africa/Lagos',
		source_encounter_uid: 'encounter-a',
		test: catalogue,
		indication: payload.indication,
		priority: 'routine',
		collection_instructions: null,
		requester: { actor_uid: 'actor-a', actor_name: 'QA', at: '2026-12-10T12:00:00Z' },
		revision: 1,
		status: 'ordered',
		accepted: null,
		terminal: null,
		specimen: null,
		replaces_order_uid: null,
		allowed_actions: ['cancel'],
		...changes
	};
}
const create = (): InvestigationAttempt => ({
	operation: 'create',
	key: crypto.randomUUID(),
	payload: structuredClone(payload),
	catalogue: structuredClone(catalogue),
	eligibility: { can_create: true }
});
const signal = () => ({ signal: new AbortController().signal });
function options() {
	useInvestigations(() => state.scope);
	return state.options as Options;
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		actor: 'actor-a',
		role: 'medical_officer',
		session: 0,
		tenant: 'tenant-a',
		branch: 'branch-a',
		permissions: [
			PERMISSIONS.ENCOUNTERS_READ,
			PERMISSIONS.PATIENTS_READ,
			PERMISSIONS.INVESTIGATIONS_READ,
			PERMISSIONS.INVESTIGATIONS_CREATE,
			PERMISSIONS.INVESTIGATIONS_CANCEL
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
it.each([PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.INVESTIGATIONS_READ])(
	'blocks encounter requests without %s, including manual refetch',
	async (permission) => {
		state.permissions = state.permissions.filter((value) => value !== permission);
		const query = options();
		expect(query.enabled).toBe(false);
		await expect(query.queryFn(signal())).rejects.toThrow('access');
		expect(server.get).not.toHaveBeenCalled();
	}
);
it.each(['tenant_uid', 'source_branch_uid', 'source_encounter_uid', 'patient_tenant_link_uid'])(
	'rejects a foreign %s in a list receipt',
	async (field) => {
		vi.mocked(server.get).mockResolvedValue({
			data: { data: { items: [item({ [field]: 'foreign' })] } }
		});
		await expect(options().queryFn(signal())).rejects.toThrow('authorized encounter');
	}
);
it('rejects a response for a different patient', async () => {
	vi.mocked(server.get).mockResolvedValue({
		data: {
			data: {
				items: [item({ patient: { uid: 'foreign', display_name: 'Other', patient_no: '2' } })]
			}
		}
	});
	await expect(options().queryFn(signal())).rejects.toThrow('authorized encounter');
});
it.each(['session', 'branch', 'tenant', 'permission', 'patient'])(
	'discards a list response after a %s change',
	async (change) => {
		const query = options();
		vi.mocked(server.get).mockImplementation(async () => {
			if (change === 'session') state.session++;
			if (change === 'branch') state.branch = 'other';
			if (change === 'tenant') state.tenant = 'other';
			if (change === 'permission') state.permissions = [];
			if (change === 'patient') state.scope = { ...state.scope, patientUid: 'other' };
			return { data: { data: { items: [item()] } } };
		});
		await expect(query.queryFn(signal())).rejects.toThrow('authorized encounter');
	}
);
it('preserves catalogue readiness and scopes selectable offerings to the tenant without a branch', async () => {
	state.branch = '';
	state.permissions = [PERMISSIONS.INVESTIGATIONS_READ];
	useInvestigationCatalogue(() => ({ q: '', limit: 20, offset: 20 }));
	const query = state.options as Options;
	vi.mocked(server.get).mockResolvedValue({ data: { data: { items: [], ready: false } } });
	expect(query.enabled).toBe(true);
	expect(await query.queryFn(signal())).toMatchObject({ data: { ready: false, items: [] } });
	expect(server.get).toHaveBeenCalledWith(
		'/investigation-catalogue',
		expect.objectContaining({ params: { q: '', limit: 20, offset: 20, selectable_only: true } })
	);
});
it('rejects disabled catalogue entries instead of silently selecting them', async () => {
	useInvestigationCatalogue(() => ({ q: 'QA', limit: 20, offset: 0 }));
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { ready: true, items: [{ ...catalogue, is_selectable: false }] } }
	});
	await expect((state.options as Options).queryFn(signal())).rejects.toThrow('unavailable');
});
it('prevents one-character catalogue searches including manual refetch', async () => {
	useInvestigationCatalogue(() => ({ q: 'Q', limit: 20, offset: 0 }));
	const query = state.options as Options;
	expect(query.enabled).toBe(false);
	await expect(query.queryFn(signal())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
});
it('allows patient-authorized detail reads without operational branch or encounter grants', async () => {
	state.branch = '';
	state.permissions = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.INVESTIGATIONS_READ];
	useInvestigationDetail(
		() => state.scope,
		() => item().uid
	);
	vi.mocked(server.get).mockResolvedValue({ data: { data: item() } });
	expect((state.options as Options).enabled).toBe(true);
	await expect((state.options as Options).queryFn(signal())).resolves.toMatchObject({
		data: item()
	});
});
it('separates query keys by viewer, tenant, branch, encounter, patient, link and page', () => {
	const first = investigations.list(state.scope, { offset: 0 }).keys(investigationSession(stores));
	for (const field of ['tenantUid', 'branchUid', 'encounterUid', 'patientUid', 'linkUid'] as const)
		expect(
			investigations
				.list({ ...state.scope, [field]: 'other' }, { offset: 0 })
				.keys(investigationSession(stores))
		).not.toEqual(first);
	expect(
		investigations.list(state.scope, { offset: 10 }).keys(investigationSession(stores))
	).not.toEqual(first);
	state.session++;
	expect(
		investigations.list(state.scope, { offset: 0 }).keys(investigationSession(stores))
	).not.toEqual(first);
});
it('creates an order with both catalogue revisions and the supplied idempotency key', async () => {
	const attempt = create();
	vi.mocked(server.post).mockResolvedValue({ data: { data: { item: item() } } });
	await mutateInvestigation(state.scope, attempt, investigationSession(stores));
	expect(server.post).toHaveBeenCalledWith(
		'/encounters/branch/branch-a/encounter-a/investigations',
		payload,
		{ headers: { 'Idempotency-Key': attempt.key } }
	);
});
it.each(['offering', 'catalogue', 'version', 'retired', 'eligibility', 'indication'])(
	'blocks an invalid %s before transmitting an order',
	async (change) => {
		const attempt = create();
		if (attempt.operation !== 'create') throw new Error('Expected create fixture');
		if (change === 'offering') attempt.payload.expected_availability_revision = null;
		if (change === 'catalogue') attempt.payload.expected_catalogue_revision++;
		if (change === 'version') attempt.payload.test_version = '2';
		if (change === 'retired') attempt.catalogue.is_selectable = false;
		if (change === 'eligibility') attempt.eligibility.can_create = false;
		if (change === 'indication') attempt.payload.indication = '  ';
		await expect(
			mutateInvestigation(state.scope, attempt, investigationSession(stores))
		).rejects.toThrow();
		expect(server.post).not.toHaveBeenCalled();
	}
);
it('requires all create grants even when server eligibility says yes', async () => {
	state.permissions = state.permissions.filter((value) => value !== PERMISSIONS.PATIENTS_READ);
	await expect(
		mutateInvestigation(state.scope, create(), investigationSession(stores))
	).rejects.toThrow('access');
	expect(server.post).not.toHaveBeenCalled();
});
it('does not gate cancellation by encounter status and sends the saved revision', async () => {
	const order = item();
	state.permissions = state.permissions.filter((value) => value !== PERMISSIONS.ENCOUNTERS_READ);
	const attempt: InvestigationAttempt = {
		operation: 'cancel',
		key: crypto.randomUUID(),
		order,
		payload: { expected_revision: 1, reason: 'Synthetic correction' }
	};
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: item({ status: 'cancelled', revision: 2 }) } }
	});
	expect(canCancelInvestigation(stores, state.scope, order)).toBe(true);
	await mutateInvestigation(state.scope, attempt, investigationSession(stores));
	expect(server.post).toHaveBeenCalledWith(`/investigations/${order.uid}/cancel`, attempt.payload, {
		headers: { 'Idempotency-Key': attempt.key }
	});
	expect(canCancelInvestigation(stores, state.scope, item({ status: 'accepted' }))).toBe(false);
	expect(canCancelInvestigation(stores, state.scope, item({ allowed_actions: [] }))).toBe(false);
	expect(InvestigationCancelSchema.safeParse({ expected_revision: 1, reason: '  ' }).success).toBe(
		false
	);
});
it('rejects an invalid mutation receipt without claiming success', async () => {
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: item({ tenant_uid: 'foreign' }) } }
	});
	await expect(
		mutateInvestigation(state.scope, create(), investigationSession(stores))
	).rejects.toThrow('receipt');
});

const patientCollection = (): InvestigationCollectionScope => ({
	kind: 'patient',
	tenantUid: 'tenant-a',
	patientUid: 'patient-a',
	linkUid: 'link-a'
});
const worklistCollection = (): InvestigationCollectionScope => ({
	kind: 'worklist',
	tenantUid: 'tenant-a',
	branchUid: 'branch-a'
});
const collectionParams = { q: '', limit: 10, offset: 0 };
function collectionOptions(scope = patientCollection()) {
	useInvestigationCollection(
		() => scope,
		() => collectionParams
	);
	return state.options as Options;
}
it('reads patient history across branches without encounter or branch-management grants', async () => {
	state.branch = '';
	state.permissions = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.INVESTIGATIONS_READ];
	const query = collectionOptions();
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { items: [item({ source_branch_uid: 'other-branch' })] } }
	});
	expect(query.enabled).toBe(true);
	await expect(query.queryFn(signal())).resolves.toBeDefined();
	expect(server.get).toHaveBeenCalledWith(
		'/patients/patient-a/investigations',
		expect.objectContaining({ params: collectionParams })
	);
});
it.each([PERMISSIONS.PATIENTS_READ, PERMISSIONS.INVESTIGATIONS_READ])(
	'blocks collection refetch without %s',
	async (permission) => {
		state.permissions = state.permissions.filter((value) => value !== permission);
		const query = collectionOptions();
		expect(query.enabled).toBe(false);
		await expect(query.queryFn(signal())).rejects.toThrow('access');
		expect(server.get).not.toHaveBeenCalled();
	}
);
it.each(['tenant_uid', 'patient_tenant_link_uid'])('rejects foreign history %s', async (field) => {
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { items: [item({ [field]: 'foreign' })] } }
	});
	await expect(collectionOptions().queryFn(signal())).rejects.toThrow('authorized history');
});
it('rejects foreign patient history and branch worklist rows', async () => {
	vi.mocked(server.get).mockResolvedValue({
		data: {
			data: {
				items: [item({ patient: { uid: 'foreign', display_name: 'Other', patient_no: 'Other' } })]
			}
		}
	});
	await expect(collectionOptions().queryFn(signal())).rejects.toThrow('authorized history');
	vi.mocked(server.get).mockResolvedValue({
		data: { data: { items: [item({ source_branch_uid: 'other-branch' })] } }
	});
	await expect(collectionOptions(worklistCollection()).queryFn(signal())).rejects.toThrow(
		'authorized history'
	);
});
it('loads the clinical worklist without laboratory grants and retains queue filters', async () => {
	state.permissions = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.INVESTIGATIONS_READ];
	const params = {
		...collectionParams,
		view: 'unreviewed' as const,
		priority: 'urgent' as const,
		offset: 10
	};
	useInvestigationCollection(worklistCollection, () => params);
	const query = state.options as Options;
	expect(query.enabled).toBe(true);
	vi.mocked(server.get).mockResolvedValue({ data: { data: { items: [] } } });
	await query.queryFn(signal());
	expect(server.get).toHaveBeenCalledWith(
		'/investigations/branch/branch-a/worklist',
		expect.objectContaining({ params })
	);
});
it('permits worklists independently of role but requires an active branch', async () => {
	state.role = 'receptionist';
	expect(collectionOptions(worklistCollection()).enabled).toBe(true);
	state.role = 'medical_officer';
	state.branch = '';
	const query = collectionOptions(worklistCollection());
	expect(query.enabled).toBe(false);
	await expect(query.queryFn(signal())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
});
it('discards collection responses after access/session replacement', async () => {
	const query = collectionOptions();
	vi.mocked(server.get).mockImplementation(async () => {
		state.session++;
		return { data: { data: { items: [item()] } } };
	});
	await expect(query.queryFn(signal())).rejects.toThrow('authorized history');
});
it('keys collections by patient/link, branch, page and viewer', () => {
	const first = investigations.collection(patientCollection(), collectionParams).keys('viewer-a');
	expect(
		investigations
			.collection(
				{ ...patientCollection(), linkUid: 'other' } as InvestigationCollectionScope,
				collectionParams
			)
			.keys('viewer-a')
	).not.toEqual(first);
	expect(
		investigations.collection(worklistCollection(), collectionParams).keys('viewer-a')
	).not.toEqual(first);
	expect(
		investigations
			.collection(patientCollection(), { ...collectionParams, offset: 10 })
			.keys('viewer-a')
	).not.toEqual(first);
	expect(
		investigations.collection(patientCollection(), collectionParams).keys('viewer-b')
	).not.toEqual(first);
	expect(patientTab('investigations', false)).toBe('demographics');
	expect(patientTab('investigations', false, false, false, false, false, true)).toBe(
		'investigations'
	);
});
