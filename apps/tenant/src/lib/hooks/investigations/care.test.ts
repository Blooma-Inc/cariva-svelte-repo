import { beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	investigationSession,
	canActOnInvestigationCare,
	canReadLaboratory,
	canReadPrivateReports
} from '$lib/utils/investigations';
import {
	validateInvestigationContent,
	InvestigationInputError
} from '$lib/validators/investigation-care';
import {
	investigationResultDraft,
	investigationResultPayload
} from '$lib/utils/investigation-results';
import { mutateInvestigationCare } from '$lib/requests/investigation-care';
import InvestigationCareStore from '$lib/store/investigations/care.svelte';
import { useInvestigationReports } from './use-investigation-reports';
import { investigations } from './fetch-key-factory';
const state = vi.hoisted(() => ({
	role: 'lab_technician',
	session: 0,
	branch: 'branch-a',
	grants: [] as string[],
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
		AppStore: { currentTenant: { uid: 'tenant-a' } },
		AuthStore: {
			get sessionKey() {
				return `actor:${state.session}`;
			},
			get accessToken() {
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: '8186b124-f8f4-41df-90c8-f8260d039fc1', tenant_uid: 'tenant-a', branch_uid: state.branch } })).toString('base64url')}.signature`;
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
		PermissionStore: { can: (permission: string) => state.grants.includes(permission) }
	}
}));
const actor = '8186b124-f8f4-41df-90c8-f8260d039fc1';
const unit: InvestigationUnit = {
	code: 'qa-unit',
	display: 'QA unit',
	system: 'urn:cariva:investigation-unit'
};
const definition: InvestigationComponentDefinition = {
	code: 'value',
	display: 'Synthetic value',
	required: true,
	value_type: 'quantity',
	quantity: { units: [unit], decimal_places: 2, minimum: '-5', maximum: '100', comparators: ['<'] }
};
function order(changes: Partial<InvestigationOrderItem> = {}): InvestigationOrderItem {
	return {
		uid: '8186b124-f8f4-41df-90c8-f8260d039fc2',
		tenant_uid: 'tenant-a',
		order_number: 'QA/1',
		revision: 1,
		source_branch_uid: 'branch-a',
		source_branch_timezone: 'Africa/Lagos',
		source_encounter_uid: 'encounter-a',
		patient_tenant_link_uid: 'link-a',
		patient: { uid: 'patient-a', display_name: 'Fictional patient', patient_no: 'QA/1' },
		test: {
			uid: actor,
			revision: 1,
			is_active: true,
			definition: {
				code: 'QA',
				version: '1',
				display: 'Fictional test',
				category: { code: 'qa', display: 'QA' },
				specimen_required: false,
				specimen_types: [{ code: 'blood', display: 'Blood' }],
				components: [definition]
			},
			approval: {
				kind: 'development_fixture',
				prepared_by: 'QA',
				source_reference: 'Synthetic fixture'
			}
		},
		indication: 'Synthetic QA',
		priority: 'routine',
		collection_instructions: null,
		requester: {
			actor_uid: actor,
			actor_name: 'QA',
			at: new Date(Date.now() - 3600000).toISOString()
		},
		accepted: null,
		terminal: null,
		specimen: null,
		replaces_order_uid: null,
		status: 'accepted',
		allowed_actions: ['accept', 'collect', 'not_performed', 'draft_create'],
		...changes
	};
}
function content(): InvestigationReportContentInput {
	return {
		performer_uid: actor,
		performed_at: new Date(Date.now() - 60000).toISOString(),
		performer_attested: true,
		performed_in_source_branch: true,
		performing_laboratory: 'Fictional QA lab',
		interpretation: 'not_assessed',
		components: [
			{
				component_code: 'value',
				quantity: { value: '0', unit },
				reference_interval: { state: 'unavailable' },
				interpretation: 'not_assessed'
			}
		]
	};
}
function report(changes: Partial<InvestigationReportItem> = {}): InvestigationReportItem {
	const attribution = order().requester;
	return {
		uid: '8186b124-f8f4-41df-90c8-f8260d039fc3',
		order_uid: order().uid,
		version: 1,
		revision: 1,
		status: 'draft',
		content: content() as InvestigationReportContentOutput,
		components: [],
		performer: attribution,
		author: attribution,
		recorded_by: attribution,
		released_by: null,
		withdrawal: null,
		correction_reason: null,
		supersedes_report_uid: null,
		superseded_by_report_uid: null,
		is_released: false,
		is_current: false,
		reported_critical: false,
		current_user_reviewed: false,
		reviews: [],
		allowed_actions: [
			'draft_update',
			'report_release',
			'report_correct',
			'report_withdraw',
			'report_review'
		],
		...changes
	};
}
function context(): InvestigationCareContext {
	return {
		tenantUid: 'tenant-a',
		branchUid: 'branch-a',
		encounterUid: 'encounter-a',
		patientUid: 'patient-a',
		linkUid: 'link-a',
		orderUid: order().uid,
		session: investigationSession(stores)
	};
}
function attempt(): InvestigationCareAttempt {
	return {
		action: 'accept',
		key: crypto.randomUUID(),
		order: order({ status: 'ordered' }),
		payload: { expected_revision: 1 }
	};
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		role: 'lab_technician',
		session: 0,
		branch: 'branch-a',
		grants: Object.values(PERMISSIONS)
	});
});
it.each(['0', '-2.50', '100', '1.23000000'])(
	'accepts allowed decimal %s without positivity assumptions',
	(value) => {
		const input = content();
		input.components![0].quantity!.value = value;
		expect(() => validateInvestigationContent(input, order(), true)).not.toThrow();
	}
);
it.each(['NaN', 'Infinity', '1.001', '-5.01', '100.01'])(
	'rejects invalid/bounded decimal %s',
	(value) => {
		const input = content();
		input.components![0].quantity!.value = value;
		expect(() => validateInvestigationContent(input, order(), true)).toThrow();
	}
);
it('rejects duplicate components, mixed value/absence and falsely normal absent values', () => {
	const duplicate = content();
	duplicate.components!.push(duplicate.components![0]);
	expect(() => validateInvestigationContent(duplicate, order())).toThrow();
	const mixed = content();
	mixed.components![0].data_absent_reason = 'not-performed';
	expect(() => validateInvestigationContent(mixed, order())).toThrow();
	const absent = content();
	absent.components![0] = {
		component_code: 'value',
		data_absent_reason: 'not-performed',
		reference_interval: { state: 'unavailable' },
		interpretation: 'normal'
	};
	expect(() => validateInvestigationContent(absent, order())).toThrow();
});
it('permits partial drafts but refuses release without required or measured results', () => {
	const draft = content();
	draft.components = [];
	expect(() => validateInvestigationContent(draft, order())).not.toThrow();
	expect(() => validateInvestigationContent(draft, order(), true)).toThrow();
	draft.components = [
		{
			component_code: 'value',
			data_absent_reason: 'not-performed',
			reference_interval: { state: 'unavailable' },
			interpretation: 'not_assessed'
		}
	];
	expect(() => validateInvestigationContent(draft, order(), true)).toThrow();
});
it('enforces range state, bound ordering, compatible units and collection chronology', () => {
	const input = content();
	input.components![0].reference_interval = { state: 'provided', low: '10', high: '1', unit };
	expect(() => validateInvestigationContent(input, order())).toThrow();
	input.components![0].reference_interval = { state: 'unavailable', text: 'Hidden range' };
	expect(() => validateInvestigationContent(input, order())).toThrow();
	input.components![0].reference_interval = {
		state: 'provided',
		low: '0',
		high: '10',
		unit: { ...unit, code: 'different' }
	};
	expect(() => validateInvestigationContent(input, order())).toThrow();
	expect(() =>
		validateInvestigationContent(
			content(),
			order({
				test: {
					...order().test,
					definition: { ...order().test.definition, specimen_required: true }
				}
			})
		)
	).toThrow();
});
it('compares unit identity by fields rather than object key order', () => {
	const input = content();
	input.components![0].quantity!.unit = {
		system: unit.system,
		display: unit.display,
		code: unit.code
	};
	expect(() => validateInvestigationContent(input, order())).not.toThrow();
});
it('builds exact result payloads without inventing default values, units or ranges', () => {
	const draft = investigationResultDraft(definition);
	expect(investigationResultPayload(definition, draft)).toBeNull();
	draft.value = '0';
	expect(() => investigationResultPayload(definition, draft)).toThrow('unit');
	draft.unit = '0';
	expect(investigationResultPayload(definition, draft)).toMatchObject({
		quantity: { value: '0', unit },
		reference_interval: { state: 'unavailable' },
		interpretation: 'not_assessed'
	});
});
it.each(['lab_technician', 'nurse', 'medical_officer', 'receptionist', 'custom_role', ''])(
	'uses effective grants for laboratory access and actions with role %s',
	(role) => {
		const session = investigationSession(stores);
		state.role = role;
		expect(investigationSession(stores)).toBe(session);
		expect(canReadLaboratory(stores)).toBe(true);
		expect(canReadPrivateReports(stores, 'branch-a')).toBe(true);
		expect(
			canActOnInvestigationCare(stores, context(), order({ status: 'ordered' }), 'accept')
		).toBe(true);
		expect(canActOnInvestigationCare(stores, context(), order(), 'draft_create')).toBe(true);
		expect(canActOnInvestigationCare(stores, context(), order(), 'report_release', report())).toBe(
			true
		);
		expect(
			canActOnInvestigationCare(
				stores,
				context(),
				order({ status: 'completed' }),
				'report_review',
				report({ status: 'final', is_released: true, is_current: true })
			)
		).toBe(true);
	}
);
it('keeps worklist, processing, result and review authority independent', () => {
	state.role = 'nurse';
	state.grants = [
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.INVESTIGATIONS_READ,
		PERMISSIONS.LABORATORY_PROCESS
	];
	expect(canReadLaboratory(stores)).toBe(false);
	expect(canReadPrivateReports(stores, 'branch-a')).toBe(false);
	expect(canActOnInvestigationCare(stores, context(), order({ status: 'ordered' }), 'accept')).toBe(
		true
	);
	expect(canActOnInvestigationCare(stores, context(), order(), 'draft_create')).toBe(false);
	state.grants.push(PERMISSIONS.LABORATORY_READ);
	expect(canReadLaboratory(stores)).toBe(true);
	state.grants = [
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.INVESTIGATIONS_READ,
		PERMISSIONS.LABORATORY_RESULTS_RECORD
	];
	expect(canReadPrivateReports(stores, 'branch-a')).toBe(true);
	expect(canActOnInvestigationCare(stores, context(), order(), 'draft_create')).toBe(true);
	expect(canActOnInvestigationCare(stores, context(), order(), 'report_release', report())).toBe(
		false
	);
	expect(
		canActOnInvestigationCare(
			stores,
			context(),
			order({ status: 'completed' }),
			'report_review',
			report({ status: 'final', is_released: true, is_current: true })
		)
	).toBe(false);
});
it.each([
	PERMISSIONS.PATIENTS_READ,
	PERMISSIONS.INVESTIGATIONS_READ,
	PERMISSIONS.LABORATORY_PROCESS
])('denies laboratory processing without %s even for the laboratory role', (permission) => {
	state.grants = state.grants.filter((grant) => grant !== permission);
	expect(canActOnInvestigationCare(stores, context(), order({ status: 'ordered' }), 'accept')).toBe(
		false
	);
});
it('keeps private content and writes in the active source branch', () => {
	expect(canReadPrivateReports(stores, 'branch-b')).toBe(false);
	state.branch = '';
	expect(canReadLaboratory(stores)).toBe(false);
	expect(canReadPrivateReports(stores, 'branch-a')).toBe(false);
	expect(canActOnInvestigationCare(stores, context(), order({ status: 'ordered' }), 'accept')).toBe(
		false
	);
});
it('never permits draft edits or release of immutable released content', () => {
	const final = report({ status: 'final', is_released: true, is_current: true });
	expect(
		canActOnInvestigationCare(
			stores,
			context(),
			order({ status: 'completed' }),
			'draft_update',
			final
		)
	).toBe(false);
	expect(
		canActOnInvestigationCare(
			stores,
			context(),
			order({ status: 'completed' }),
			'report_release',
			final
		)
	).toBe(false);
	state.role = 'medical_officer';
	expect(
		canActOnInvestigationCare(
			stores,
			context(),
			order({ status: 'completed' }),
			'report_review',
			final
		)
	).toBe(true);
	expect(
		canActOnInvestigationCare(stores, context(), order({ status: 'completed' }), 'report_review', {
			...final,
			is_current: false
		})
	).toBe(false);
});
it('requires correction authority in addition to edit/release grants for correction drafts', () => {
	state.grants = state.grants.filter((item) => item !== PERMISSIONS.LABORATORY_RESULTS_CORRECT);
	expect(
		canActOnInvestigationCare(
			stores,
			context(),
			order(),
			'draft_update',
			report({ supersedes_report_uid: actor })
		)
	).toBe(false);
});
it('posts the exact acceptance revision and idempotency key', async () => {
	vi.mocked(server.post).mockResolvedValue({ data: { data: { item: order() } } });
	const input = attempt();
	await mutateInvestigationCare(context(), input);
	expect(server.post).toHaveBeenCalledWith(
		`/investigations/${order().uid}/accept`,
		{ expected_revision: 1 },
		{ headers: { 'Idempotency-Key': input.key } }
	);
});
it('blocks stale revisions and foreign receipts', async () => {
	const input = attempt();
	input.payload = { expected_revision: 2 };
	await expect(mutateInvestigationCare(context(), input)).rejects.toThrow('revisions');
	expect(server.post).not.toHaveBeenCalled();
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: order({ tenant_uid: 'foreign' }) } }
	});
	await expect(mutateInvestigationCare(context(), attempt())).rejects.toThrow('receipt');
});
it('retries an uncertain action with its original key/payload and does not overwrite it', async () => {
	const editor = new InvestigationCareStore(stores, context());
	vi.mocked(server.post)
		.mockRejectedValueOnce(new Error('Network lost'))
		.mockResolvedValueOnce({ data: { data: { item: order(), replayed: true } } });
	const input = attempt();
	await editor.submit(input);
	input.payload = { expected_revision: 100 };
	await editor.submit(attempt());
	expect(vi.mocked(server.post).mock.calls[1]).toEqual(vi.mocked(server.post).mock.calls[0]);
	expect(editor.saved?.replayed).toBe(true);
	expect(editor.pending).toBeNull();
});
it('requires fresh review after conflicts but retains editable drafts after local input errors', async () => {
	const editor = new InvestigationCareStore(stores, context());
	vi.mocked(server.post).mockRejectedValue(
		new AxiosError('Conflict', '409', undefined, undefined, {
			status: 409,
			data: { message: 'Changed' }
		} as never)
	);
	await editor.submit(attempt());
	expect(editor.needsReload).toBe(true);
	await editor.submit(attempt());
	expect(server.post).toHaveBeenCalledTimes(1);
	expect(new InvestigationInputError('Invalid range')).toBeInstanceOf(Error);
});
it('discards late receipts after session replacement', async () => {
	const editor = new InvestigationCareStore(stores, context());
	vi.mocked(server.post).mockImplementation(async () => {
		state.session++;
		return { data: { data: { item: order() } } };
	});
	expect(await editor.submit(attempt())).toBeNull();
	expect(editor.saved).toBeNull();
	expect(editor.pending).toBeNull();
});
it('accepts private report responses for a nurse with result authority', async () => {
	state.role = 'nurse';
	state.grants = [
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.INVESTIGATIONS_READ,
		PERMISSIONS.LABORATORY_RESULTS_RECORD
	];
	useInvestigationReports(context, () => ({ limit: 5, offset: 0 }));
	const options = state.options as {
		enabled: boolean;
		queryFn: (arg: { signal: AbortSignal }) => Promise<unknown>;
	};
	expect(options.enabled).toBe(true);
	vi.mocked(server.get).mockResolvedValue({ data: { data: [report()] } });
	await expect(options.queryFn({ signal: new AbortController().signal })).resolves.toBeDefined();
});
it('rechecks permissions before retrying an uncertain mutation', async () => {
	const current = context();
	const input = attempt();
	vi.mocked(server.post).mockRejectedValueOnce(new Error('Network lost'));
	await expect(mutateInvestigationCare(current, input)).rejects.toThrow('Network lost');
	state.grants = state.grants.filter((grant) => grant !== PERMISSIONS.LABORATORY_PROCESS);
	await expect(mutateInvestigationCare(current, input)).rejects.toThrow('changed');
	expect(server.post).toHaveBeenCalledTimes(1);
});
it('keeps an uncertain retry valid after a role-only change', async () => {
	const editor = new InvestigationCareStore(stores, context());
	vi.mocked(server.post)
		.mockRejectedValueOnce(new Error('Network lost'))
		.mockResolvedValueOnce({ data: { data: { item: order(), replayed: true } } });
	await editor.submit(attempt());
	state.role = 'nurse';
	await editor.submit(attempt());
	expect(vi.mocked(server.post).mock.calls[1]).toEqual(vi.mocked(server.post).mock.calls[0]);
	expect(editor.saved?.replayed).toBe(true);
});
it('allows branchless released-report reads but rejects draft leakage', async () => {
	state.role = 'receptionist';
	state.branch = '';
	state.grants = [PERMISSIONS.PATIENTS_READ, PERMISSIONS.INVESTIGATIONS_READ];
	useInvestigationReports(context, () => ({ limit: 5, offset: 0 }));
	const options = state.options as {
		enabled: boolean;
		queryFn: (arg: { signal: AbortSignal }) => Promise<unknown>;
	};
	expect(options.enabled).toBe(true);
	vi.mocked(server.get).mockResolvedValue({
		data: { data: [report({ status: 'final', is_released: true })] }
	});
	await expect(options.queryFn({ signal: new AbortController().signal })).resolves.toBeDefined();
	vi.mocked(server.get).mockResolvedValue({ data: { data: [report()] } });
	await expect(options.queryFn({ signal: new AbortController().signal })).rejects.toThrow(
		'authorized'
	);
});
it('uses separate laboratory and clinical collection paths', () => {
	expect(
		investigations.collection(
			{ kind: 'laboratory', tenantUid: 'tenant-a', branchUid: 'branch-a' },
			{ q: '', limit: 10, offset: 0 }
		).path
	).toBe('/laboratory/branch/branch-a/orders');
});

it('records a self-collected specimen and rejects future collection times', async () => {
	const current = order({
		test: { ...order().test, definition: { ...order().test.definition, specimen_required: true } }
	});
	const sample: InvestigationSpecimenItem = {
		uid: actor,
		specimen_type: 'blood',
		specimen_display: 'Blood',
		collected_at: content().performed_at,
		collector_uid: actor,
		collector_name: 'QA',
		recorder_uid: actor,
		recorder_name: 'QA',
		recorded_at: content().performed_at,
		status: 'available',
		notes: null
	};
	const input: InvestigationCareAttempt = {
		action: 'collect',
		key: crypto.randomUUID(),
		order: current,
		payload: {
			expected_revision: 1,
			specimen_type: 'blood',
			collected_at: sample.collected_at,
			collected_by_self: true
		}
	};
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: { ...current, revision: 2, specimen: sample } } }
	});
	await expect(mutateInvestigationCare(context(), input)).resolves.toMatchObject({
		order: { specimen: { uid: actor } }
	});
	input.payload = {
		...input.payload,
		collected_at: new Date(Date.now() + 3600000).toISOString()
	} as InvestigationCollectSpecimen;
	await expect(mutateInvestigationCare(context(), input)).rejects.toThrow();
	expect(server.post).toHaveBeenCalledTimes(1);
});

const nurse = '8186b124-f8f4-41df-90c8-f8260d039fd9';
const needsSpecimen = () =>
	order({
		test: { ...order().test, definition: { ...order().test.definition, specimen_required: true } }
	});
function collection(changes: Partial<InvestigationCollectSpecimen> = {}): InvestigationCareAttempt {
	return {
		action: 'collect',
		key: crypto.randomUUID(),
		order: needsSpecimen(),
		payload: {
			expected_revision: 1,
			specimen_type: 'blood',
			collected_at: content().performed_at,
			collected_by_self: false,
			collector_uid: nurse,
			...changes
		}
	};
}
function collected(collector_uid: string) {
	vi.mocked(server.post).mockResolvedValue({
		data: {
			data: {
				item: {
					...needsSpecimen(),
					revision: 2,
					specimen: { uid: actor, collector_uid, recorder_uid: actor }
				}
			}
		}
	});
}
it('records a specimen collected by another staff member', async () => {
	collected(nurse);
	const attempt = collection();
	await expect(mutateInvestigationCare(context(), attempt)).resolves.toMatchObject({
		order: { specimen: { collector_uid: nurse, recorder_uid: actor } }
	});
	expect(server.post).toHaveBeenCalledWith(
		`/investigations/${order().uid}/specimens`,
		expect.objectContaining({ collected_by_self: false, collector_uid: nurse }),
		{ headers: { 'Idempotency-Key': attempt.key } }
	);
});
it('rejects a receipt that names a different collector', async () => {
	collected(actor);
	await expect(mutateInvestigationCare(context(), collection())).rejects.toThrow('does not match');
});
it.each([
	{ collector_uid: undefined },
	{ collector_uid: 'nurse' },
	{ collected_by_self: true, collector_uid: nurse }
])('never sends an unclear collector %j', async (changes) => {
	await expect(mutateInvestigationCare(context(), collection(changes))).rejects.toThrow();
	expect(server.post).not.toHaveBeenCalled();
});
it('keeps the form open when the server refuses the collector', async () => {
	const store = new InvestigationCareStore(stores, context());
	vi.mocked(server.post).mockRejectedValue(
		new AxiosError('Bad request', undefined, undefined, undefined, {
			status: 400,
			data: { code: 'INVALID_SPECIMEN_COLLECTOR', message: 'Invalid collector' }
		} as never)
	);
	expect(await store.submit(collection())).toBeNull();
	expect(store.invalidCollector).toBe(true);
	expect(store.needsReload).toBe(false);
	expect(store.pending).toBeNull();
	expect(store.error).toContain('Choose someone else');
});

it('keeps draft saving distinct from release and uses PATCH only for draft replacement', async () => {
	const input: InvestigationCareAttempt = {
		action: 'draft_create',
		key: crypto.randomUUID(),
		order: order(),
		payload: { expected_order_revision: 1, content: content() }
	};
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { order: order({ revision: 2 }), report: report() } }
	});
	await expect(mutateInvestigationCare(context(), input)).resolves.toMatchObject({
		report: { status: 'draft' },
		order: { status: 'accepted' }
	});
	const update: InvestigationCareAttempt = {
		action: 'draft_update',
		key: crypto.randomUUID(),
		order: order(),
		report: report(),
		payload: { expected_order_revision: 1, expected_report_revision: 1, content: content() }
	};
	vi.mocked(server.patch).mockResolvedValue({
		data: { data: { order: order({ revision: 2 }), report: report({ revision: 2 }) } }
	});
	await mutateInvestigationCare(context(), update);
	expect(server.patch).toHaveBeenCalledWith(
		`/investigations/${order().uid}/reports/${report().uid}`,
		expect.objectContaining({ expected_report_revision: 1 }),
		{ headers: { 'Idempotency-Key': update.key } }
	);
});

it('releases complete results, creates correction versions and retains withdrawal state', async () => {
	const current = order();
	const draft = report();
	const final = report({ revision: 2, status: 'final', is_released: true, is_current: true });
	const revisions = { expected_order_revision: 1, expected_report_revision: 1 };
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { order: order({ status: 'completed', revision: 2 }), report: final } }
	});
	await expect(
		mutateInvestigationCare(context(), {
			action: 'report_release',
			key: crypto.randomUUID(),
			order: current,
			report: draft,
			payload: revisions
		})
	).resolves.toMatchObject({ report: { status: 'final' }, order: { status: 'completed' } });
	const correction = report({ uid: actor, version: 2, supersedes_report_uid: final.uid });
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { order: order({ status: 'completed' }), report: correction } }
	});
	await expect(
		mutateInvestigationCare(context(), {
			action: 'report_correct',
			key: crypto.randomUUID(),
			order: order({ status: 'completed' }),
			report: final,
			payload: { ...revisions, expected_report_revision: 2, reason: 'Synthetic correction' }
		})
	).resolves.toMatchObject({ report: { status: 'draft', version: 2 } });
	expect(final.status).toBe('final');
	vi.mocked(server.post).mockResolvedValue({
		data: {
			data: {
				order: order({ status: 'completed', report_summary: { result_resolution_required: true } }),
				report: { ...final, status: 'entered-in-error', revision: 3, is_current: false }
			}
		}
	});
	await expect(
		mutateInvestigationCare(context(), {
			action: 'report_withdraw',
			key: crypto.randomUUID(),
			order: order({ status: 'completed' }),
			report: final,
			payload: { ...revisions, expected_report_revision: 2, reason: 'Wrong specimen' }
		})
	).resolves.toMatchObject({
		report: { status: 'entered-in-error' },
		order: { report_summary: { result_resolution_required: true } }
	});
});

it('acknowledges only an exact current version with attributed review receipt', async () => {
	state.role = 'medical_officer';
	const final = report({ status: 'final', is_released: true, is_current: true });
	const input: InvestigationCareAttempt = {
		action: 'report_review',
		key: crypto.randomUUID(),
		order: order({ status: 'completed' }),
		report: final,
		payload: {
			expected_order_revision: 1,
			expected_report_revision: 1,
			follow_up_note: 'Synthetic review'
		}
	};
	vi.mocked(server.post).mockResolvedValue({
		data: {
			data: {
				order: order({ status: 'completed' }),
				report: { ...final, current_user_reviewed: true },
				review: { report_uid: final.uid, reviewer: { actor_uid: actor } }
			}
		}
	});
	await expect(mutateInvestigationCare(context(), input)).resolves.toMatchObject({
		report: { current_user_reviewed: true }
	});
	vi.mocked(server.post).mockResolvedValue({
		data: {
			data: {
				order: order({ status: 'completed' }),
				report: final,
				review: { report_uid: 'foreign', reviewer: { actor_uid: actor } }
			}
		}
	});
	await expect(mutateInvestigationCare(context(), input)).rejects.toThrow('receipt');
});

it('preserves an editable draft after validation failure instead of queuing an impossible retry', async () => {
	const editor = new InvestigationCareStore(stores, context());
	const input = content();
	input.components![0].quantity!.value = '999';
	await editor.submit({
		action: 'draft_create',
		key: crypto.randomUUID(),
		order: order(),
		payload: { expected_order_revision: 1, content: input }
	});
	expect(editor.needsReload).toBe(false);
	expect(editor.pending).toBeNull();
	expect(editor.error).toContain('bounds');
	expect(server.post).not.toHaveBeenCalled();
});
