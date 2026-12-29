import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import { compile } from 'svelte/compiler';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import {
	usePrescriptions,
	usePrescribingContext,
	useMedicationCatalogue
} from './use-prescriptions';
import { prescriptions } from './fetch-key-factory';
import {
	prescriptionSession,
	canActOnPrescription,
	medicationName,
	medicationSource,
	prescriptionCourse,
	prescriptionError,
	prescriptionLineProblem,
	prescriptionLabel
} from '$lib/utils/prescriptions';
import { mutatePrescription } from '$lib/requests/prescriptions';
import {
	PrescribeBatchSchema,
	PrescriptionLineSchema,
	CancelPrescriptionSchema,
	PrescriptionPageSchema
} from '$lib/validators/prescriptions';
const state = vi.hoisted(() => ({
	actor: '8186b124-f8f4-41df-90c8-f8260d039fc1',
	session: 0,
	tenant: '8186b124-f8f4-41df-90c8-f8260d039fc2',
	branch: '8186b124-f8f4-41df-90c8-f8260d039fc3',
	permissions: [] as string[],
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
				branch_assignments: [
					{
						branch: {
							uid: '8186b124-f8f4-41df-90c8-f8260d039fc3',
							name: 'Main',
							is_active: true,
							timezone: 'Africa/Lagos'
						}
					}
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
const scope: PrescriptionScope = {
	tenantUid: state.tenant,
	branchUid: state.branch,
	patientUid: '8186b124-f8f4-41df-90c8-f8260d039fc4',
	encounterUid: '8186b124-f8f4-41df-90c8-f8260d039fc5',
	linkUid: '8186b124-f8f4-41df-90c8-f8260d039fc6'
};
const medication: PrescriptionCatalogueItem = {
	uid: '8186b124-f8f4-41df-90c8-f8260d039fc7',
	code: '308191',
	version: '2026-12',
	display: 'Amoxicillin 500 MG Oral Capsule',
	term_type: 'SCD',
	ingredients: [
		{
			code: '723',
			display: 'Amoxicillin',
			numerator_value: '500',
			numerator_unit: 'MG',
			denominator_value: '1',
			denominator_unit: 'capsule'
		}
	],
	dosage_form: { code: '316965', display: 'Oral Capsule' },
	routes: ['oral'],
	dose_units: ['capsule'],
	source_uri: 'https://rxnav.nlm.nih.gov/REST/rxcui/308191/historystatus.json',
	catalogue_revision: 1,
	is_active: true,
	is_selectable: true
};
const line: PrescriptionLine = {
	medication_uid: medication.uid,
	medication_version: medication.version,
	expected_catalogue_revision: 1,
	dose_value: '1',
	dose_unit: 'capsule',
	route: 'oral',
	schedule: {
		kind: 'times',
		starts_at: '2026-12-07T13:00:00.000Z',
		times: ['08:00', '14:00', '20:00'],
		every_days: 1
	},
	duration_value: 5,
	duration_unit: 'd',
	patient_instructions: 'Follow the prescribed schedule.',
	notes: null
};
const payload: PrescriptionBatchPayload = {
	allergy_list_revision: 2,
	allergy_read_token: 'signed-token',
	allergy_acknowledged: true,
	items: [line]
};
const group = '8186b124-f8f4-41df-90c8-f8260d039fe1';
const receipt = (...items: PrescriptionItem[]) => ({
	data: { data: { group_uid: group, items, replayed: false } }
});
const item = (changes: Partial<PrescriptionItem> = {}): PrescriptionItem => ({
	uid: '8186b124-f8f4-41df-90c8-f8260d039fc8',
	tenant_uid: scope.tenantUid,
	patient_uid: scope.patientUid,
	patient_tenant_link_uid: scope.linkUid,
	source_branch_uid: scope.branchUid,
	source_encounter_uid: scope.encounterUid,
	revision: 1,
	status: 'prescribed',
	medication,
	dose_value: '1',
	dose_unit: 'capsule',
	route: 'oral',
	frequency: '3 times a day',
	schedule: line.schedule,
	group_uid: '8186b124-f8f4-41df-90c8-f8260d039fe1',
	schedule_timezone: 'Africa/Lagos',
	duration_value: 5,
	duration_unit: 'd',
	patient_instructions: line.patient_instructions,
	dosage_text: '1 capsule orally three times daily for 5 days',
	notes: null,
	prescriber_uid: state.actor,
	prescriber_name: 'Abiola Adesina',
	authored_at: '2026-12-07T13:00:00Z',
	allergy_list_revision: 2,
	allergy_acknowledged_by_uid: state.actor,
	allergy_acknowledged_at: '2026-12-07T13:00:00Z',
	status_reason: null,
	status_changed_by_uid: null,
	status_changed_by_name: null,
	status_changed_at: null,
	no_administrations_confirmed: null,
	allowed_actions: ['cancel', 'entered_in_error'],
	...changes
});
const options = () => state.options as Options;
const run = () => options().queryFn({ signal: new AbortController().signal });
beforeEach(() => {
	vi.clearAllMocks();
	state.session = 0;
	state.tenant = scope.tenantUid;
	state.permissions = [
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.PATIENTS_READ,
		PERMISSIONS.ALLERGIES_READ,
		PERMISSIONS.PRESCRIPTIONS_READ,
		PERMISSIONS.PRESCRIPTIONS_CREATE,
		PERMISSIONS.PRESCRIPTIONS_CANCEL,
		PERMISSIONS.PRESCRIPTIONS_STOP,
		PERMISSIONS.PRESCRIPTIONS_CORRECT
	];
});
it.each([PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.PRESCRIPTIONS_READ])(
	'blocks list reads without %s',
	async (permission) => {
		state.permissions = state.permissions.filter((p) => p !== permission);
		usePrescriptions(() => scope);
		expect(options().enabled).toBe(false);
		await expect(run()).rejects.toThrow();
		expect(server.get).not.toHaveBeenCalled();
	}
);
it('does not require allergy permission for prescription history but requires it for prescribing context', () => {
	state.permissions = state.permissions.filter((p) => p !== PERMISSIONS.ALLERGIES_READ);
	usePrescriptions(() => scope);
	expect(options().enabled).toBe(true);
	usePrescribingContext(
		() => scope,
		() => true
	);
	expect(options().enabled).toBe(false);
});
it('rejects foreign patient receipts and late session responses', async () => {
	usePrescriptions(() => scope);
	vi.mocked(server.get).mockResolvedValueOnce({
		data: {
			data: {
				items: [item({ patient_uid: crypto.randomUUID() })],
				eligibility: { can_create: true, reason: null }
			}
		}
	});
	await expect(run()).rejects.toThrow('does not match');
	vi.mocked(server.get).mockImplementationOnce(async () => {
		state.session++;
		return { data: { data: { items: [], eligibility: { can_create: true, reason: null } } } };
	});
	await expect(run()).rejects.toThrow('does not match');
});
it('scopes cache keys by patient, viewer and catalogue filters', () => {
	const key = prescriptions.read(scope, 'list').keys(prescriptionSession(stores));
	expect(
		prescriptions
			.read({ ...scope, patientUid: crypto.randomUUID() }, 'list')
			.keys(prescriptionSession(stores))
	).not.toEqual(key);
	state.session++;
	expect(prescriptions.read(scope, 'list').keys(prescriptionSession(stores))).not.toEqual(key);
});
it('keeps catalogue-not-loaded distinct from no matching products', async () => {
	useMedicationCatalogue(
		() => ({ limit: 20, offset: 0 }),
		() => true
	);
	vi.mocked(server.get).mockResolvedValueOnce({ data: { data: { ready: false, items: [] } } });
	expect(await run()).toMatchObject({ data: { ready: false, items: [] } });
});
it.each(['', '0', '-1', 'NaN', 'Infinity', '1e3', '1.123456789'])(
	'rejects invalid dose %s',
	(dose_value) => {
		expect(PrescriptionLineSchema.safeParse({ ...line, dose_value }).success).toBe(false);
	}
);
it('preserves notes separately and normalizes blank notes', () => {
	expect(PrescriptionLineSchema.parse({ ...line, notes: '  \n  ' }).notes).toBeNull();
	expect(PrescriptionLineSchema.parse({ ...line, notes: ' Note\nSecond line ' }).notes).toBe(
		'Note\nSecond line'
	);
	expect(PrescriptionLineSchema.safeParse({ ...line, notes: 'a'.repeat(2001) }).success).toBe(
		false
	);
});
it('requires allergy acknowledgement and explicit no-administration confirmation', () => {
	expect(PrescribeBatchSchema.safeParse({ ...payload, allergy_acknowledged: false }).success).toBe(
		false
	);
	expect(
		CancelPrescriptionSchema.safeParse({ reason: 'Order withdrawn', expected_revision: 1 }).success
	).toBe(false);
	expect(
		CancelPrescriptionSchema.safeParse({
			reason: 'Order withdrawn',
			expected_revision: 1,
			no_administrations_occurred: false
		}).success
	).toBe(false);
});
it.each([PERMISSIONS.ALLERGIES_READ, PERMISSIONS.PATIENTS_READ, PERMISSIONS.PRESCRIPTIONS_CREATE])(
	'denies direct create without %s',
	async (permission) => {
		state.permissions = state.permissions.filter((p) => p !== permission);
		await expect(
			mutatePrescription(
				scope,
				{ operation: 'create', key: crypto.randomUUID(), payload },
				prescriptionSession(stores)
			)
		).rejects.toThrow();
		expect(server.post).not.toHaveBeenCalled();
	}
);
it('sends the exact create key and validates the receipt', async () => {
	const key = crypto.randomUUID();
	vi.mocked(server.post).mockResolvedValueOnce(receipt(item()));
	await expect(
		mutatePrescription(scope, { operation: 'create', key, payload }, prescriptionSession(stores))
	).resolves.toMatchObject({ items: [{ uid: item().uid }] });
	expect(server.post).toHaveBeenCalledWith(
		`${prescriptions.read(scope, 'list').path}/batch`,
		payload,
		{ headers: { 'Idempotency-Key': key } }
	);
});
it('gates terminal actions by permissions and current server actions', () => {
	expect(canActOnPrescription(stores, scope, item(), 'cancel')).toBe(true);
	expect(canActOnPrescription(stores, scope, item({ allowed_actions: [] }), 'cancel')).toBe(false);
	expect(canActOnPrescription(stores, scope, item({ status: 'cancelled' }), 'cancel')).toBe(false);
	state.permissions = state.permissions.filter((p) => p !== PERMISSIONS.PRESCRIPTIONS_CORRECT);
	expect(canActOnPrescription(stores, scope, item(), 'entered_in_error')).toBe(false);
});
it.each([
	'prescription-modal',
	'prescribe-form',
	'prescription-line-form',
	'prescription-lines',
	'schedule-fields',
	'dose-time-field',
	'prescriptions-list',
	'correction-form',
	'prescription-content'
])('compiles %s without warnings', (name) => {
	const filename = `src/lib/components/prescriptions/${name}.svelte`;
	const result = compile(readFileSync(filename, 'utf8'), {
		filename,
		generate: 'client',
		runes: true
	});
	expect(result.warnings).toEqual([]);
	expect(() =>
		execFileSync(process.execPath, ['--check', '--input-type=module'], { input: result.js.code })
	).not.toThrow();
});

const outcomes = {
	cancel: ['cancel', 'cancelled'],
	stop: ['stop', 'stopped'],
	entered_in_error: ['entered-in-error', 'entered-in-error']
} as const;
it.each(['cancel', 'stop', 'entered_in_error'] as const)(
	'sends reasoned %s without requiring an open encounter on the client',
	async (operation) => {
		const before = item({ allowed_actions: ['cancel', 'stop', 'entered_in_error'] });
		const reason = 'Order was recorded against the wrong visit';
		const key = crypto.randomUUID();
		vi.mocked(server.post).mockResolvedValueOnce({
			data: {
				data: {
					item: item({
						revision: 2,
						status: outcomes[operation][1],
						status_reason: reason,
						status_changed_by_uid: state.actor,
						no_administrations_confirmed: operation === 'cancel' ? true : null
					}),
					replayed: false
				}
			}
		});
		await expect(
			mutatePrescription(
				scope,
				{
					operation,
					key,
					item: before,
					payload: {
						expected_revision: 1,
						reason,
						...(operation === 'cancel' ? { no_administrations_occurred: true } : {})
					}
				},
				prescriptionSession(stores)
			)
		).resolves.toMatchObject({ items: [{ revision: 2 }] });
		expect(vi.mocked(server.post).mock.calls[0][0]).toBe(
			`${prescriptions.read(scope, 'list').path}/${before.uid}/${outcomes[operation][0]}`
		);
		expect(vi.mocked(server.post).mock.calls[0][1]).toEqual({
			expected_revision: 1,
			reason,
			...(operation === 'cancel' ? { no_administrations_occurred: true } : {})
		});
		expect(vi.mocked(server.post).mock.calls[0][2]).toEqual({
			headers: { 'Idempotency-Key': key }
		});
	}
);
it('rejects a receipt with a different prescribed dose', async () => {
	vi.mocked(server.post).mockResolvedValueOnce(receipt(item({ dose_value: '2' })));
	await expect(
		mutatePrescription(
			scope,
			{ operation: 'create', key: crypto.randomUUID(), payload },
			prescriptionSession(stores)
		)
	).rejects.toThrow('receipt could not be verified');
});

const injection: PrescriptionCatalogueItem = {
	uid: '8186b124-f8f4-41df-90c8-f8260d039fc9',
	system: 'urn:cariva:medication-product',
	code: 'CAR-ART-60',
	version: '2026-12-local',
	display: 'Artesunate 60 MG Powder for Injection',
	term_type: null,
	ingredients: [
		{
			code: 'artesunate',
			display: 'Artesunate',
			numerator_value: '60',
			numerator_unit: 'MG',
			denominator_value: '1',
			denominator_unit: 'vial',
			system: 'urn:cariva:medication-ingredient'
		}
	],
	dosage_form: { code: 'injection', display: 'Injection' },
	routes: ['intravenous', 'intramuscular'],
	dose_units: ['mg', 'vial'],
	source_uri: null,
	terms_uri: null,
	matched_alias: null,
	catalogue_revision: 1,
	is_active: true,
	is_selectable: true
};
const ward = (changes: Partial<PrescriptionItem> = {}) =>
	item({
		medication: injection,
		dose_value: '120',
		dose_unit: 'mg',
		route: 'intravenous',
		frequency: 'Every 12 hours',
		schedule: { kind: 'interval', starts_at: '2026-12-25T08:00:00Z', interval_hours: 12 },
		schedule_timezone: 'Africa/Lagos',
		ends_at: '2026-12-28T08:00:00Z',
		group_uid: '8186b124-f8f4-41df-90c8-f8260d039fd1',
		duration_value: 3,
		duration_unit: 'd',
		dosage_text: '120 mg intravenously every 12 hours for 3 days',
		allowed_actions: ['cancel', 'stop', 'entered_in_error'],
		...changes
	});
it('reads injections, stopped orders and orders without a set length', async () => {
	usePrescriptions(() => scope);
	const items = [
		ward(),
		ward({
			status: 'stopped',
			status_reason: 'Malaria parasite test negative',
			status_changed_by_uid: state.actor,
			status_changed_by_name: 'Abiola Adesina',
			status_changed_at: '2026-12-26T09:00:00Z',
			allowed_actions: []
		}),
		ward({ duration_value: null, duration_unit: null, ends_at: null })
	];
	vi.mocked(server.get).mockResolvedValueOnce({
		data: { data: { items, eligibility: { can_create: true, reason: null } } }
	});
	expect(await run()).toMatchObject({
		data: {
			items: [
				{
					route: 'intravenous',
					dose_unit: 'mg',
					allowed_actions: ['cancel', 'stop', 'entered_in_error']
				},
				{ status: 'stopped' },
				{ duration_value: null }
			]
		}
	});
});
it('keeps the list readable when the server adds a code this version does not know', () => {
	const parsed = PrescriptionPageSchema.parse({
		items: [ward({ status: 'on-hold', route: 'nasal', allowed_actions: ['resume'] })],
		eligibility: { can_create: false, reason: null }
	});
	expect(prescriptionLabel(parsed.items[0].status)).toBe('On hold');
});
it('reads local and multi-route products from the catalogue', async () => {
	useMedicationCatalogue(
		() => ({ q: 'para', limit: 20, offset: 0 }),
		() => true
	);
	const paracetamol = {
		...medication,
		display: 'Acetaminophen 500 MG Oral Tablet',
		matched_alias: 'Paracetamol',
		routes: ['oral', 'rectal'],
		dose_units: ['tablet', 'mg', 'g']
	};
	vi.mocked(server.get).mockResolvedValueOnce({
		data: { data: { ready: true, items: [paracetamol, injection] } }
	});
	expect(await run()).toMatchObject({
		data: { items: [{ matched_alias: 'Paracetamol' }, { source_uri: null, term_type: null }] }
	});
});
it('describes new prescription values in plain words', () => {
	expect(prescriptionLabel('stopped')).toBe('Stopped');
	expect(prescriptionLabel('entered-in-error')).toBe('Entered in error');
	expect(prescriptionLabel('intravenous')).toBe('Intravenous');
	expect(medicationSource(medication)).toBe('RxNorm');
	expect(medicationSource(injection)).toBe('Local product');
	expect(prescriptionCourse(item({ duration_value: 1 }), 'Africa/Lagos')).toBe('1 day');
	expect(prescriptionCourse(ward(), 'UTC')).toBe('3 days · ends 28 Dec 2026, 09:00');
	expect(prescriptionCourse(ward({ status: 'stopped' }), 'UTC')).toBe('3 days');
	expect(prescriptionCourse(ward({ duration_value: null, ends_at: null }), 'UTC')).toBe(
		'Until stopped'
	);
	expect(
		prescriptionCourse(ward({ schedule: { kind: 'once' }, duration_value: null }), 'UTC')
	).toBe('One dose');
});
it('accepts every published route and unit and rejects unknown ones', () => {
	expect(
		PrescriptionLineSchema.safeParse({ ...line, route: 'intravenous', dose_unit: 'vial' }).success
	).toBe(true);
	expect(PrescriptionLineSchema.safeParse({ ...line, route: 'nasal' }).success).toBe(false);
	expect(PrescriptionLineSchema.safeParse({ ...line, dose_unit: 'spoon' }).success).toBe(false);
});
it('never sends free-text frequency and keeps duration and schedule consistent', () => {
	expect(PrescriptionLineSchema.parse({ ...line, frequency: 'TDS' })).not.toHaveProperty(
		'frequency'
	);
	expect(PrescriptionLineSchema.safeParse({ ...line, schedule: undefined }).success).toBe(false);
	expect(PrescriptionLineSchema.safeParse({ ...line, duration_unit: null }).success).toBe(false);
	expect(
		PrescriptionLineSchema.safeParse({ ...line, duration_value: null, duration_unit: null }).success
	).toBe(true);
	expect(
		PrescriptionLineSchema.safeParse({
			...line,
			schedule: { kind: 'once', starts_at: '2026-12-07T13:00:00Z' }
		}).success
	).toBe(false);
	expect(
		PrescriptionLineSchema.safeParse({
			...line,
			schedule: { ...line.schedule, starts_at: '2026-12-07T13:00:00' }
		}).success
	).toBe(false);
});
it('shows the local name first without inventing one', () => {
	const paracetamol = {
		...medication,
		display: 'Acetaminophen 500 MG Oral Tablet',
		ingredients: [{ ...medication.ingredients[0], display: 'Acetaminophen' }]
	};
	expect(medicationName(paracetamol)).toBe('Acetaminophen 500 MG Oral Tablet');
	expect(medicationName({ ...paracetamol, matched_alias: 'Paracetamol' })).toBe(
		'Paracetamol (acetaminophen) 500 MG Oral Tablet'
	);
	expect(
		medicationName({
			...paracetamol,
			matched_alias: 'Local mix',
			display: 'Drug A 1 MG / Drug B 2 MG Oral Tablet',
			ingredients: [
				{ ...medication.ingredients[0], display: 'Drug A' },
				{ ...medication.ingredients[0], display: 'Drug B' }
			]
		})
	).toBe('Local mix (Drug A 1 MG / Drug B 2 MG Oral Tablet)');
});
it('ignores the server frequency text but rejects a receipt with another schedule', async () => {
	const send = () =>
		mutatePrescription(
			scope,
			{ operation: 'create', key: crypto.randomUUID(), payload },
			prescriptionSession(stores)
		);
	const reply = (changes: Partial<PrescriptionItem>) =>
		vi.mocked(server.post).mockResolvedValueOnce(receipt(item(changes)));
	reply({
		frequency: 'Any words the server writes',
		schedule: { ...line.schedule, starts_at: '2026-12-07T14:00:00+01:00' }
	});
	await expect(send()).resolves.toMatchObject({ items: [{ uid: item().uid }] });
	reply({ schedule: { ...line.schedule, times: ['08:00', '20:00'] } });
	await expect(send()).rejects.toThrow('receipt could not be verified');
	reply({ schedule: null });
	await expect(send()).rejects.toThrow('receipt could not be verified');
	reply({ duration_value: null, duration_unit: null });
	await expect(send()).rejects.toThrow('receipt could not be verified');
});
it.each([
	['PRESCRIPTION_ALLERGIES_CHANGED', /Nothing was saved and your list is kept/],
	['PRESCRIPTION_ALLERGY_READ_REQUIRED', /Nothing was saved and your list is kept/],
	['BRANCH_TIMEZONE_REQUIRED', /no valid time zone/]
])('explains %s plainly', (code, message) => {
	const error = Object.assign(new AxiosError('Bad request'), {
		response: { status: 400, data: { code, message: 'Raw server text' } }
	});
	expect(prescriptionError(error)).toMatch(message);
});
it('keeps the server message for other refusals', () => {
	const error = Object.assign(new AxiosError('Bad request'), {
		response: { status: 400, data: { code: 'OTHER', message: 'Raw server text' } }
	});
	expect(prescriptionError(error)).toBe('Raw server text');
});
it('needs the stop permission and the server action to stop', async () => {
	const active = item({ allowed_actions: ['stop'] });
	const stop = () =>
		mutatePrescription(
			scope,
			{
				operation: 'stop',
				key: crypto.randomUUID(),
				item: active,
				payload: { expected_revision: 1, reason: 'Rash after the second dose' }
			},
			prescriptionSession(stores)
		);
	expect(canActOnPrescription(stores, scope, active, 'stop')).toBe(true);
	expect(canActOnPrescription(stores, scope, item(), 'stop')).toBe(false);
	vi.mocked(server.post).mockResolvedValueOnce({
		data: {
			data: { item: item({ revision: 2, status: 'cancelled', status_changed_by_uid: state.actor }) }
		}
	});
	await expect(stop()).rejects.toThrow('receipt could not be verified');
	vi.mocked(server.post).mockClear();
	state.permissions = state.permissions.filter((p) => p !== PERMISSIONS.PRESCRIPTIONS_STOP);
	expect(canActOnPrescription(stores, scope, active, 'stop')).toBe(false);
	await expect(stop()).rejects.toThrow('access or session changed');
	expect(server.post).not.toHaveBeenCalled();
});
it('changes the cache scope when a stop override changes', () => {
	const before = prescriptionSession(stores);
	state.permissions = state.permissions.filter((p) => p !== PERMISSIONS.PRESCRIPTIONS_STOP);
	expect(prescriptionSession(stores)).not.toBe(before);
});
it('never offers cancel or correction on a stopped order', () => {
	const stopped = ward({ status: 'stopped' });
	expect(canActOnPrescription(stores, scope, stopped, 'cancel')).toBe(false);
	expect(canActOnPrescription(stores, scope, stopped, 'entered_in_error')).toBe(false);
});
it('sends the new order fields and refuses a receipt that lost them', async () => {
	const marked = {
		...payload,
		items: [{ ...line, matched_alias: 'Paracetamol', give_on_site: true as const }]
	};
	const send = () =>
		mutatePrescription(
			scope,
			{ operation: 'create', key: crypto.randomUUID(), payload: marked },
			prescriptionSession(stores)
		);
	const named = { ...item().medication, matched_alias: 'Paracetamol' };
	vi.mocked(server.post).mockResolvedValueOnce(
		receipt(item({ medication: named, give_on_site: true }))
	);
	await expect(send()).resolves.toMatchObject({
		items: [{ give_on_site: true, medication: { matched_alias: 'Paracetamol' } }]
	});
	expect(vi.mocked(server.post).mock.calls[0][1]).toEqual(marked);
	vi.mocked(server.post).mockResolvedValueOnce(receipt(item({ medication: named })));
	await expect(send()).rejects.toThrow('receipt could not be verified');
	vi.mocked(server.post).mockResolvedValueOnce(receipt(item({ give_on_site: true })));
	await expect(send()).rejects.toThrow('receipt could not be verified');
});
const second = { ...line, dose_value: '2' };
const secondItem = item({ uid: '8186b124-f8f4-41df-90c8-f8260d039fe2', dose_value: '2' });
const sendBatch = () =>
	mutatePrescription(
		scope,
		{
			operation: 'create',
			key: '8186b124-f8f4-41df-90c8-f8260d039fe3',
			payload: { ...payload, items: [line, second] }
		},
		prescriptionSession(stores)
	);
it('sends several drugs under one allergy check and accepts them in any order', async () => {
	vi.mocked(server.post).mockResolvedValueOnce(receipt(secondItem, item()));
	await expect(sendBatch()).resolves.toMatchObject({ items: [{ dose_value: '2' }, {}] });
	expect(vi.mocked(server.post).mock.calls[0][1]).toEqual({ ...payload, items: [line, second] });
});
it.each([
	['one drug is missing', [item()]],
	['one drug is repeated', [item(), item()]],
	['one drug differs', [item(), { ...secondItem, dose_value: '3' }]],
	['one drug belongs to another group', [item(), { ...secondItem, group_uid: null }]],
	['one drug belongs to another patient', [item(), { ...secondItem, patient_uid: state.actor }]]
])('rejects a batch receipt when %s', async (_, items) => {
	vi.mocked(server.post).mockResolvedValueOnce(receipt(...items));
	await expect(sendBatch()).rejects.toThrow('receipt could not be verified');
});
it('allows 1 to 20 drugs in one save', () => {
	const size = (length: number) =>
		PrescribeBatchSchema.safeParse({ ...payload, items: Array.from({ length }, () => line) })
			.success;
	expect([0, 1, 20, 21].map(size)).toEqual([false, true, true, false]);
});
describe('finding the refused drug', () => {
	const refused = (data: object, status = 400) =>
		Object.assign(new AxiosError('Refused'), { response: { status, data } });
	it.each([
		[{ code: 'INVALID_MEDICATION_REGIMEN', details: { index: 1 } }],
		[{ code: 'VALIDATION_ERROR', details: { field: 'items.1.dose_value' } }],
		[{ code: 'VALIDATION_ERROR', details: [{ loc: ['body', 'items', 1, 'schedule'] }] }],
		[{ code: 'VALIDATION_ERROR', details: { 'body.items[1].route': 'Bad value' } }],
		[{ code: 'VALIDATION_ERROR', errors: [{ field: 'items -> 1 -> times', message: 'items 0' }] }]
	])('reads the position from %j', (data) => {
		expect(prescriptionLineProblem(refused(data), 3)?.index).toBe(1);
	});
	it('asks to select the medication again when its local name is refused', () => {
		const details = { field: 'matched_alias', index: 1 };
		expect(
			prescriptionLineProblem(refused({ code: 'INVALID_MEDICATION_PRODUCT', details }), 2)
		).toEqual({ index: 1, message: expect.stringContaining('select the medication again') });
	});
	it('does not guess a position', () => {
		const data = { code: 'MEDICATION_CATALOGUE_CHANGED' };
		expect(prescriptionLineProblem(refused(data, 409), 2)?.index).toBeNull();
		expect(prescriptionLineProblem(refused(data, 409), 1)?.index).toBe(0);
		expect(
			prescriptionLineProblem(refused({ ...data, details: { index: 5 } }, 409), 2)?.index
		).toBeNull();
		expect(
			prescriptionLineProblem(refused({ code: 'PRESCRIPTION_ENCOUNTER_CLOSED' }, 409), 1)
		).toBeNull();
		expect(prescriptionLineProblem(new Error('Connection lost'), 1)).toBeNull();
	});
});
