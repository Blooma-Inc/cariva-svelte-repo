import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { admissionSession } from '$lib/utils/admissions';
import server from '$lib/requests';
import type { RootStore } from '$lib/store/index.svelte';
import Harness from '$lib/components/admissions/tests/harness.svelte';
import {
	access,
	admission,
	ids,
	list,
	modals,
	refusal,
	stores,
	uid
} from '$lib/components/admissions/tests/fixtures';
import BedModal from '../bed-modal.svelte';
import { bed, createClient, occupied, overview } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({
	stores: (await import('$lib/components/admissions/tests/fixtures')).stores
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({ toast: { success: vi.fn() } }));
const place = (number: number, assignment = uid(30)) => ({
	assignment_uid: assignment,
	bed_uid: uid(100 + number),
	bed_label: `Bed ${number}`,
	ward_uid: ids.ward,
	ward_name: 'Male ward',
	assigned_at: '2026-12-26T10:30:00Z'
});
const settled = (over: Partial<AdmissionItem> = {}) =>
	admission({ current_bed: place(4), allowed_actions: ['transfer_bed', 'release_bed'], ...over });
const waiting = (over: Partial<AdmissionItem> = {}) =>
	admission({ current_bed: null, allowed_actions: ['assign_bed'], ...over });
let client: QueryClient;
let current: AdmissionItem;
let beds: BedItem[];
const base = `/admissions/branch/${ids.branch}/${uid(20)}`;
const button = (name: string) => page.getByRole('button', { name, exact: true });
const posts = () => vi.mocked(server.post).mock.calls;
const closed = () =>
	vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({ name: 'BED_MODAL', open: false })
	);
type Mode =
	| { mode: 'view' | 'assign' | 'ready'; bed: BedItem }
	| { mode: 'place'; item: AdmissionItem };
function open(context: Mode) {
	const scope = {
		tenantUid: ids.tenant,
		branchUid: ids.branch,
		timezone: 'Africa/Lagos',
		session: admissionSession(stores as unknown as RootStore)
	};
	modals.bedModal =
		context.mode === 'place'
			? { ...scope, ...context }
			: { ...scope, ...context, branchName: 'Surulere branch' };
	return render(Harness, { client, Content: BedModal });
}
const pick = (name: string) => page.getByText(name, { exact: true }).click();
beforeEach(async () => {
	await page.viewport(1440, 900);
	client = createClient();
	current = settled();
	beds = [bed(1), bed(3), bed(4, occupied), bed(5)];
	access.assigned = true;
	access.permissions = new Set([
		PERMISSIONS.WARDS_READ,
		PERMISSIONS.BEDS_READ,
		PERMISSIONS.BEDS_MANAGE,
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.ENCOUNTERS_READ
	]);
	vi.clearAllMocks();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.patch).mockReset();
	vi.mocked(server.get).mockImplementation(async (path, config) => {
		if (path.endsWith('/overview')) return { data: { data: overview() } };
		if (path.endsWith('/beds')) return list(beds);
		if (path === base) return { data: { data: current } };
		return list(config?.params?.has_bed === false && current.current_bed ? [] : [current]);
	});
});
afterEach(() => client.clear());

it('shows who is in a bed and opens the stay', async () => {
	open({ mode: 'view', bed: bed(4, occupied) });
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
	await expect.element(page.getByText('26 Dec 2026, 11:30')).toBeVisible();
	await expect.element(button('Transfer')).toBeVisible();
	await expect.element(button('Release')).toBeVisible();
	await button('Open stay').click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ name: 'ENCOUNTER_DETAILS_MODAL', encounter_uid: ids.stay })
	);
});
it('hides Transfer and Release without beds.manage or when the server blocks them', async () => {
	access.permissions.delete(PERMISSIONS.BEDS_MANAGE);
	const first = open({ mode: 'view', bed: bed(4, occupied) });
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
	await expect.element(button('Transfer')).not.toBeInTheDocument();
	await expect.element(button('Release')).not.toBeInTheDocument();
	first.unmount();
	client.clear();
	access.permissions.add(PERMISSIONS.BEDS_MANAGE);
	current = settled({ allowed_actions: ['discharge'] });
	open({ mode: 'view', bed: bed(4, occupied) });
	await expect.element(page.getByText('Musa Garba')).toBeVisible();
	await expect.element(button('Transfer')).not.toBeInTheDocument();
	await expect.element(button('Release')).not.toBeInTheDocument();
});
it('says so when nobody is listed in an occupied bed, or the patient cannot be loaded', async () => {
	const first = open({ mode: 'view', bed: bed(2, occupied) });
	await expect.element(page.getByText('This bed may have changed')).toBeVisible();
	first.unmount();
	client.clear();
	vi.mocked(server.get).mockRejectedValue(refusal(500, '', 'Server unavailable'));
	open({ mode: 'view', bed: bed(4, occupied) });
	await expect.element(page.getByText('Couldn’t load the patient in this bed')).toBeVisible();
});
it('assigns a waiting patient to a free bed', async () => {
	current = waiting();
	open({ mode: 'assign', bed: bed(1) });
	await expect.element(button('Assign Bed 1')).toBeDisabled();
	await pick('Musa Garba');
	vi.mocked(server.post).mockResolvedValue({ data: { data: settled({ current_bed: place(1) }) } });
	await button('Assign Bed 1').click();
	await closed();
	expect(posts()[0]).toEqual([
		`${base}/bed`,
		{ bed_uid: uid(101), expected_assignment_uid: null },
		{ headers: { 'Idempotency-Key': expect.any(String) } }
	]);
});
it('says when nobody is waiting, and never hides a failed load', async () => {
	const first = open({ mode: 'assign', bed: bed(1) });
	await expect.element(page.getByText('Nobody is waiting for a bed')).toBeVisible();
	first.unmount();
	client.clear();
	vi.mocked(server.get).mockRejectedValue(refusal(500, '', 'Server unavailable'));
	open({ mode: 'assign', bed: bed(1) });
	await expect
		.element(page.getByText('Server unavailable. This does not mean nobody is waiting.'))
		.toBeVisible();
});
it('shows the ward rule and asks for a reason before using the bed', async () => {
	current = waiting();
	open({ mode: 'assign', bed: bed(1) });
	await pick('Musa Garba');
	vi.mocked(server.post).mockRejectedValueOnce(refusal(409, 'BED_GENDER_POLICY'));
	await button('Assign Bed 1').click();
	await expect.element(page.getByText('Male ward is for male patients')).toBeVisible();
	await button('Assign Bed 1').click();
	await expect.element(page.getByText('Enter a reason for using this ward.')).toBeVisible();
	expect(posts()).toHaveLength(1);
	await page.getByLabelText('Reason for using this ward').fill('No bed in Female ward tonight.');
	vi.mocked(server.post).mockResolvedValue({ data: { data: settled({ current_bed: place(1) }) } });
	await button('Assign Bed 1').click();
	await closed();
	expect(posts()[0][1]).not.toHaveProperty('policy_override_reason');
	expect(posts()[1][1]).toEqual({
		bed_uid: uid(101),
		expected_assignment_uid: null,
		policy_override_reason: 'No bed in Female ward tonight.'
	});
	expect(posts()[1][2]).not.toEqual(posts()[0][2]);
});
it('keeps the patient when the bed was just taken and offers another bed', async () => {
	current = waiting();
	open({ mode: 'assign', bed: bed(1) });
	await pick('Musa Garba');
	vi.mocked(server.post).mockImplementationOnce(async () => {
		beds = [bed(1, occupied), bed(3)];
		throw refusal(409, 'BED_OCCUPIED');
	});
	await button('Assign Bed 1').click();
	await expect.element(page.getByText('Bed 1 was just taken')).toBeVisible();
	await button('Choose another bed').click();
	await expect.element(page.getByText('Musa Garba · waiting for a bed')).toBeVisible();
	await expect.element(page.getByRole('radio', { name: 'Bed 1' })).not.toBeInTheDocument();
	await pick('Bed 3');
	await button('Assign bed').click();
	await vi.waitFor(() => expect(posts()[1]?.[1]).toMatchObject({ bed_uid: uid(103) }));
});
it('transfers from the open assignment and refreshes the beds when one was taken', async () => {
	open({ mode: 'view', bed: bed(4, occupied) });
	await button('Transfer').click();
	await expect.element(page.getByText('Bed 4 goes to cleaning after the transfer.')).toBeVisible();
	await pick('Bed 5');
	vi.mocked(server.post).mockImplementationOnce(async () => {
		beds = [bed(1), bed(3), bed(4, occupied), bed(5, occupied)];
		throw refusal(409, 'BED_OCCUPIED');
	});
	await button('Transfer').click();
	await expect.element(page.getByText('Bed 5 was just taken')).toBeVisible();
	await expect.element(page.getByText(/Musa Garba is still in Male ward · Bed 4/)).toBeVisible();
	await expect.element(page.getByRole('radio', { name: 'Bed 5' })).not.toBeInTheDocument();
	await expect.element(button('Transfer')).toBeDisabled();
	await pick('Bed 3');
	vi.mocked(server.post).mockResolvedValue({ data: { data: settled({ current_bed: place(3) }) } });
	await button('Transfer').click();
	await closed();
	expect(posts().map(([, body]) => body)).toEqual([
		{ bed_uid: uid(105), expected_assignment_uid: uid(30) },
		{ bed_uid: uid(103), expected_assignment_uid: uid(30) }
	]);
});
it('uses the new assignment after someone else moved the patient', async () => {
	open({ mode: 'place', item: settled() });
	await pick('Bed 1');
	vi.mocked(server.post).mockImplementationOnce(async () => {
		current = settled({ current_bed: place(5, uid(31)) });
		throw refusal(409, 'BED_ASSIGNMENT_CHANGED');
	});
	await button('Transfer').click();
	await expect.element(page.getByText('This patient’s bed changed')).toBeVisible();
	await expect.element(page.getByText('Musa Garba · now in Male ward · Bed 5')).toBeVisible();
	await button('Transfer').click();
	await vi.waitFor(() =>
		expect(posts()[1]?.[1]).toEqual({ bed_uid: uid(101), expected_assignment_uid: uid(31) })
	);
});
it('releases a bed only with a reason', async () => {
	open({ mode: 'view', bed: bed(4, occupied) });
	await button('Release').click();
	await expect.element(button('Release bed')).toBeDisabled();
	await page.getByLabelText('Reason for release').fill('Wrong bed chosen');
	vi.mocked(server.post).mockResolvedValue({ data: { data: waiting() } });
	await button('Release bed').click();
	await closed();
	expect(posts()[0].slice(0, 2)).toEqual([
		`${base}/bed/release`,
		{ expected_assignment_uid: uid(30), reason: 'Wrong bed chosen' }
	]);
});
it('retries an unconfirmed transfer with the same key', async () => {
	open({ mode: 'place', item: settled() });
	await pick('Bed 1');
	vi.mocked(server.post).mockRejectedValueOnce(new AxiosError('Network Error'));
	await button('Transfer').click();
	await expect.element(page.getByText('We could not confirm this was saved')).toBeVisible();
	await expect.element(button('Transfer')).toBeDisabled();
	vi.mocked(server.post).mockResolvedValue({ data: { data: settled({ current_bed: place(1) }) } });
	await button('Try again').click();
	await closed();
	expect(posts()[1]).toEqual(posts()[0]);
});
it('stops when the stay has ended', async () => {
	open({ mode: 'place', item: settled() });
	await pick('Bed 1');
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ADMISSION_NOT_ACTIVE'));
	await button('Transfer').click();
	await expect.element(page.getByText(/This hospital stay has already ended/)).toBeVisible();
	await expect.element(button('Transfer')).not.toBeInTheDocument();
});

const dirtyBed = (status: BedStatus = 'cleaning') => {
	access.permissions = new Set([PERMISSIONS.BEDS_READ, PERMISSIONS.BEDS_UPDATE]);
	vi.mocked(server.get).mockResolvedValue({ data: { data: bed(3, { status }) } });
	return bed(3, { status: 'cleaning', is_available: false });
};
const bedPath = `/facility/branch/${ids.branch}/beds/${uid(103)}`;
it('marks a cleaned bed as ready without needing to see patients', async () => {
	open({ mode: 'ready', bed: dirtyBed() });
	await expect.element(page.getByText('Male ward · Surulere branch')).toBeVisible();
	await expect.element(page.getByText('Cleaning', { exact: true })).toBeVisible();
	await button('Mark as ready').click();
	await closed();
	expect(vi.mocked(server.patch).mock.calls).toEqual([[bedPath, { status: 'in_service' }]]);
});
it('never puts a bed in maintenance back into use', async () => {
	open({ mode: 'ready', bed: dirtyBed('maintenance') });
	await button('Mark as ready').click();
	await expect.element(page.getByText(/Bed 3 is now in maintenance/)).toBeVisible();
	expect(server.patch).not.toHaveBeenCalled();
	await expect.element(button('Mark as ready')).not.toBeInTheDocument();
});
it('can try again after a failed save, and accepts a bed that is already ready', async () => {
	open({ mode: 'ready', bed: dirtyBed() });
	vi.mocked(server.patch).mockRejectedValueOnce(new AxiosError('Network Error'));
	await button('Mark as ready').click();
	await expect.element(page.getByText('We could not confirm the change')).toBeVisible();
	vi.mocked(server.get).mockResolvedValue({ data: { data: bed(3) } });
	await button('Mark as ready').click();
	await closed();
	expect(server.patch).toHaveBeenCalledTimes(1);
});
it('does not mark a bed as ready after the permission is blocked', async () => {
	const target = dirtyBed();
	access.permissions.delete(PERMISSIONS.BEDS_UPDATE);
	open({ mode: 'ready', bed: target });
	await expect.element(page.getByText('Access changed')).toBeVisible();
	await expect.element(button('Mark as ready')).not.toBeInTheDocument();
});
