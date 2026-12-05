import { beforeEach, expect, it, vi } from 'vitest';
import { compile } from 'svelte/compiler';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import server from '$lib/requests';
import { PERMISSIONS } from '$lib/configs/permissions';
import { stores } from '$lib/store/index.svelte';
import { useClinicalNotes } from './use-clinical-notes';
import { clinicalNotes } from './fetch-key-factory';
import { mutateClinicalNote } from '$lib/requests/clinical-notes';
import { canActOnNote, noteSession } from '$lib/utils/clinical-notes';
import { ClinicalNoteSchema, noteContent } from '$lib/validators/clinical-notes';
const state = vi.hoisted(() => ({
	actor: 'actor-a',
	version: 0,
	tenant: 'tenant-a',
	branch: 'branch-a',
	permissions: [] as string[],
	scope: {} as ClinicalNoteScope,
	options: null as unknown
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('@tanstack/svelte-query', () => ({
	createQuery: (options: () => unknown) => {
		state.options = options();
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
				return JSON.stringify([state.actor, state.version]);
			},
			get accessToken() {
				return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ user: { uid: state.actor, tenant_uid: state.tenant, branch_uid: state.branch } })).toString('base64url')}.signature`;
			},
			user: {
				branch_assignments: [
					{ revoked_at: null, branch: { uid: 'branch-a', name: 'Main', is_active: true } }
				]
			}
		},
		PermissionStore: { can: (permission: string) => state.permissions.includes(permission) }
	}
}));

type Options = {
	enabled: boolean;
	staleTime: number;
	queryKey: readonly unknown[];
	queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
};
const signal = () => ({ signal: new AbortController().signal });
const grants = [
	PERMISSIONS.ENCOUNTERS_READ,
	PERMISSIONS.CLINICAL_NOTES_READ,
	PERMISSIONS.CLINICAL_NOTES_CREATE,
	PERMISSIONS.CLINICAL_NOTES_UPDATE,
	PERMISSIONS.CLINICAL_NOTES_FINALIZE
];
const row = (changes: Partial<ClinicalNoteDetail> = {}) =>
	({
		uid: 'note-a',
		tenant_uid: 'tenant-a',
		branch_uid: 'branch-a',
		encounter_uid: 'encounter-a',
		patient_uid: 'patient-a',
		patient_tenant_link_uid: 'link-a',
		author_uid: 'actor-a',
		recorder_uid: 'actor-a',
		state: 'draft',
		version: 1,
		title: null,
		body: 'Review completed.\nContinue follow-up.',
		allowed_actions: ['update', 'finalize', 'discard'],
		...changes
	}) as ClinicalNoteDetail;
function options(kind: keyof ClinicalNoteReads = 'list') {
	useClinicalNotes(
		() => state.scope,
		kind,
		() => ({ limit: 10, offset: 0 }),
		() => 'note-a'
	);
	return state.options as Options;
}
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(state, {
		actor: 'actor-a',
		version: 0,
		tenant: 'tenant-a',
		branch: 'branch-a',
		permissions: [...grants],
		scope: {
			tenantUid: 'tenant-a',
			branchUid: 'branch-a',
			encounterUid: 'encounter-a',
			patientUid: 'patient-a',
			linkUid: 'link-a'
		}
	});
});
it('separates list/detail read access from create eligibility', async () => {
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.CLINICAL_NOTES_CREATE];
	expect(options().enabled).toBe(false);
	expect(options('eligibility').enabled).toBe(true);
	await expect(options().queryFn(signal())).rejects.toThrow('access');
	expect(server.get).not.toHaveBeenCalled();
});
it.each(['tenant_uid', 'branch_uid', 'encounter_uid', 'patient_uid', 'patient_tenant_link_uid'])(
	'rejects wrong-scope note %s',
	async (key) => {
		vi.mocked(server.get).mockResolvedValue({ data: { data: [row({ [key]: 'other' })] } });
		await expect(options().queryFn(signal())).rejects.toThrow('do not match');
	}
);
it('rejects another author’s private draft but accepts their finalized note', async () => {
	vi.mocked(server.get)
		.mockResolvedValueOnce({ data: { data: [row({ author_uid: 'other' })] } })
		.mockResolvedValueOnce({ data: { data: [row({ author_uid: 'other', state: 'final' })] } });
	await expect(options().queryFn(signal())).rejects.toThrow('do not match');
	await expect(options().queryFn(signal())).resolves.toMatchObject({ data: [{ state: 'final' }] });
});
it.each(['actor', 'version', 'permissions', 'scope'])(
	'rejects pending note data after %s changes',
	async (key) => {
		const query = options();
		vi.mocked(server.get).mockImplementation(async () => {
			if (key === 'actor') state.actor = 'other';
			if (key === 'version') state.version++;
			if (key === 'permissions') state.permissions = [];
			if (key === 'scope') state.scope.patientUid = 'other';
			return { data: { data: [row()] } };
		});
		await expect(query.queryFn(signal())).rejects.toThrow('do not match');
	}
);
it('validates the detail UID and body, and forwards cancellation', async () => {
	const context = signal();
	vi.mocked(server.get)
		.mockResolvedValueOnce({ data: { data: row({ uid: 'other' }) } })
		.mockResolvedValueOnce({ data: { data: row() } });
	await expect(options('detail').queryFn(context)).rejects.toThrow('do not match');
	await expect(options('detail').queryFn(context)).resolves.toMatchObject({
		data: { uid: 'note-a' }
	});
	expect(server.get).toHaveBeenLastCalledWith(
		'/encounters/branch/branch-a/encounter-a/clinical-notes/note-a',
		{ params: { limit: 10, offset: 0 }, signal: context.signal }
	);
});
it('keeps cache keys scoped by note, link, viewer access and pagination', () => {
	const first = options();
	expect(first.staleTime).toBe(30000);
	expect(options('eligibility').staleTime).toBe(0);
	state.permissions = grants.slice(1);
	expect(options().queryKey).not.toEqual(first.queryKey);
	expect(clinicalNotes.all({ ...state.scope, linkUid: 'other' })).not.toEqual(
		clinicalNotes.all(state.scope)
	);
	expect(clinicalNotes.read(state.scope, 'list', { offset: 10 }).keys('a')).not.toEqual(
		clinicalNotes.read(state.scope, 'list', { offset: 0 }).keys('a')
	);
});
it('requires ownership, explicit allowed actions and a separate finalize permission', () => {
	expect(canActOnNote(stores, state.scope, row(), 'finalize')).toBe(true);
	expect(canActOnNote(stores, state.scope, row({ author_uid: 'other' }), 'finalize')).toBe(false);
	expect(canActOnNote(stores, state.scope, row({ allowed_actions: [] }), 'update')).toBe(false);
	expect(canActOnNote(stores, state.scope, row({ state: 'final' }), 'discard')).toBe(false);
	state.permissions = grants.filter((p) => p !== PERMISSIONS.CLINICAL_NOTES_FINALIZE);
	expect(canActOnNote(stores, state.scope, row(), 'finalize')).toBe(false);
});
const key = '0b8bfd42-9ae5-46fb-8218-dcdb640030bc';
it('permits create-without-read, uses the retry header and never fetches history', async () => {
	state.permissions = [PERMISSIONS.ENCOUNTERS_READ, PERMISSIONS.CLINICAL_NOTES_CREATE];
	vi.mocked(server.post).mockResolvedValue({ data: { data: row() } });
	await expect(
		mutateClinicalNote(
			state.scope,
			{ operation: 'create', payload: { title: null, body: 'Review completed.' }, key },
			noteSession(stores)
		)
	).resolves.toMatchObject({ uid: 'note-a' });
	expect(server.post).toHaveBeenCalledWith(
		'/encounters/branch/branch-a/encounter-a/clinical-notes',
		{ title: null, body: 'Review completed.' },
		{ headers: { 'Idempotency-Key': key } }
	);
	expect(server.get).not.toHaveBeenCalled();
});
it('preserves the saved revision when finalizing and rejects wrong receipts', async () => {
	vi.mocked(server.post)
		.mockResolvedValueOnce({ data: { data: row({ state: 'final', version: 2 }) } })
		.mockResolvedValueOnce({ data: { data: row({ uid: 'other', state: 'final' }) } });
	const request: ClinicalNoteAttempt = {
		operation: 'finalize',
		note: row(),
		payload: { expected_version: 1 },
		key
	};
	await expect(
		mutateClinicalNote(state.scope, request, noteSession(stores))
	).resolves.toMatchObject({ state: 'final' });
	expect(server.post).toHaveBeenNthCalledWith(
		1,
		'/encounters/branch/branch-a/encounter-a/clinical-notes/note-a/finalize',
		{ expected_version: 1 },
		{ headers: { 'Idempotency-Key': key } }
	);
	await expect(mutateClinicalNote(state.scope, request, noteSession(stores))).rejects.toThrow(
		'receipt'
	);
});
it('rejects invalid content and retry keys before sending', async () => {
	expect(() => noteContent({ title: 'Title', body: '   ' })).toThrow();
	expect(noteContent({ title: '  ', body: 'First line.\nSecond line.' })).toEqual({
		title: null,
		body: 'First line.\nSecond line.'
	});
	await expect(
		mutateClinicalNote(
			state.scope,
			{ operation: 'create', payload: { title: null, body: 'Note' }, key: 'invalid' },
			noteSession(stores)
		)
	).rejects.toThrow('retry key');
	expect(server.post).not.toHaveBeenCalled();
});
it.each(['note-modal', 'note-content-form', 'note-confirm-form', 'notes-list'])(
	'generates valid browser JavaScript for %s',
	(name) => {
		const filename = `src/lib/components/clinical-notes/${name}.svelte`;
		const output = compile(readFileSync(filename, 'utf8'), { filename, generate: 'client' });
		expect(() =>
			execFileSync(process.execPath, ['--check', '--input-type=module'], { input: output.js.code })
		).not.toThrow();
	},
	20000
);

it.each(['', '   ', '\n\t'])(
	'reports one required-content error for a blank clinical note (%j)',
	(body) => {
		const result = ClinicalNoteSchema.safeParse({ title: '', body });
		expect(result.success).toBe(false);
		if (!result.success)
			expect(result.error.issues.map((issue) => issue.message)).toEqual([
				'Enter the clinical note.'
			]);
	}
);
