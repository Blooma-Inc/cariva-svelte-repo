import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { admissionSession } from '$lib/utils/admissions';
import server from '$lib/requests';
import type { RootStore } from '$lib/store/index.svelte';
import AdmitModal from '../admit-modal.svelte';
import AttendingModal from '../attending-modal.svelte';
import DischargeModal from '../discharge-modal.svelte';
import Harness from './harness.svelte';
import { access, admission, ids, list, modals, refusal, stores, uid, visit } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({ stores: (await import('./fixtures')).stores }));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({ toast: { success: vi.fn() } }));
let client: QueryClient;
let visits: EncounterItem[];
const button = (name: string) => page.getByRole('button', { name, exact: true });
const base = `/admissions/branch/${ids.branch}`;
const posts = () => vi.mocked(server.post).mock.calls;
function admit(...blocked: string[]) {
	blocked.forEach((permission) => access.permissions.delete(permission));
	modals.admitModal = {
		tenantUid: ids.tenant,
		branchUid: ids.branch,
		patientUid: ids.patient,
		patientName: 'Musa Garba',
		patientNo: 'CAR/SRH/0512',
		timezone: 'Africa/Lagos',
		session: admissionSession(stores as unknown as RootStore)
	};
	return render(Harness, { client, Content: AdmitModal });
}
function discharge(item = admission()) {
	modals.dischargeModal = {
		tenantUid: ids.tenant,
		branchUid: ids.branch,
		timezone: 'Africa/Lagos',
		session: admissionSession(stores as unknown as RootStore),
		item
	};
	return render(Harness, { client, Content: DischargeModal });
}
async function choose(field: RegExp, option: string) {
	await page.getByRole('button', { name: field }).click();
	await page.getByRole('option', { name: option, exact: true }).click();
}
beforeEach(async () => {
	await page.viewport(1440, 900);
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	visits = [visit()];
	access.assigned = true;
	access.permissions = new Set([
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.ADMISSIONS_CREATE,
		PERMISSIONS.DISCHARGE_CREATE,
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.ENCOUNTERS_UPDATE,
		PERMISSIONS.ENCOUNTERS_CLOSE,
		PERMISSIONS.CLINICAL_NOTES_READ,
		PERMISSIONS.BEDS_READ,
		PERMISSIONS.BEDS_MANAGE
	]);
	vi.clearAllMocks();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/practitioners'))
			return list([{ uid: ids.doctor, display_name: 'Amina Bello' }]);
		if (path.endsWith('/beds'))
			return list([
				{
					uid: ids.bed,
					tenant_uid: ids.tenant,
					branch_uid: ids.branch,
					ward_name: 'Male ward',
					label: 'Bed 4',
					is_available: true
				}
			]);
		return list(visits);
	});
});
afterEach(() => client.clear());

it('admits from an open visit and opens the new stay', async () => {
	admit();
	await expect
		.element(page.getByText('This completes the current visit and starts a hospital stay.'))
		.toBeVisible();
	await expect
		.element(page.getByText('ENC/2026/000131 · started 26 Dec 2026, 09:40'))
		.toBeVisible();
	await button('Admit patient').click();
	await expect.element(page.getByText('Enter the reason for admission.')).toBeVisible();
	expect(server.post).not.toHaveBeenCalled();
	await page.getByRole('combobox', { name: 'Attending doctor (optional)' }).click();
	await page.getByRole('option', { name: 'Amina Bello' }).click();
	await page.getByLabelText('Reason for admission').fill('Severe malaria');
	vi.mocked(server.post).mockResolvedValue({ data: { data: admission({ current_bed: null }) } });
	await button('Admit patient').click();
	await vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
			expect.objectContaining({ name: 'ENCOUNTER_DETAILS_MODAL', encounter_uid: ids.stay })
		)
	);
	expect(posts()[0]).toEqual([
		base,
		{
			patient_uid: ids.patient,
			source: 'outpatient',
			attending_uid: ids.doctor,
			reason_for_admission: 'Severe malaria',
			source_encounter_uid: ids.visit,
			bed_uid: null
		},
		{ headers: { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f-]{36}$/) } }
	]);
});
it('shows the bed field only to staff who can manage beds', async () => {
	const first = admit();
	await expect.element(page.getByRole('combobox', { name: 'Bed (optional)' })).toBeVisible();
	first.unmount();
	client.clear();
	vi.mocked(server.get).mockClear();
	admit(PERMISSIONS.BEDS_MANAGE);
	await expect.element(page.getByLabelText('Reason for admission')).toBeVisible();
	await expect
		.element(page.getByRole('combobox', { name: 'Bed (optional)' }))
		.not.toBeInTheDocument();
	expect(vi.mocked(server.get).mock.calls.some(([path]) => path.endsWith('/beds'))).toBe(false);
});
it('does not offer a doctor list the user may not read', async () => {
	admit(PERMISSIONS.ENCOUNTERS_UPDATE);
	await expect.element(page.getByText(/No attending doctor will be recorded/)).toBeVisible();
	expect(vi.mocked(server.get).mock.calls.some(([path]) => path.endsWith('/practitioners'))).toBe(
		false
	);
});
it('explains an open visit to staff who cannot close visits', async () => {
	admit(PERMISSIONS.ENCOUNTERS_CLOSE);
	await expect.element(page.getByText('This patient has an open visit')).toBeVisible();
	await expect
		.element(
			page.getByText('Close visit ENC/2026/000131 first, or ask a doctor to admit the patient.')
		)
		.toBeVisible();
	await expect.element(button('Admit patient')).not.toBeInTheDocument();
});
it.each([
	[[visit({ uid: ids.stay, encounter_class: 'inpatient' })], 'This patient is already admitted'],
	[[visit(), visit({ uid: uid(40) })], 'This patient has more than one open visit']
])('stops before a form that cannot be saved', async (rows, message) => {
	visits = rows;
	admit();
	await expect.element(page.getByText(message)).toBeVisible();
	await expect.element(button('Admit patient')).not.toBeInTheDocument();
});
it('admits without a visit when none is open, and ignores care sessions', async () => {
	visits = [visit({ part_of_encounter_uid: ids.stay })];
	admit();
	await choose(/^Where the patient came from/, 'Referral');
	await page.getByLabelText('Reason for admission').fill('Referred with sepsis');
	await button('Admit patient').click();
	await vi.waitFor(() =>
		expect(posts()[0]?.[1]).toMatchObject({ source: 'referral', source_encounter_uid: null })
	);
});
it('shows an error, not a form, when open visits cannot be checked', async () => {
	vi.mocked(server.get).mockRejectedValue(refusal(500, '', 'Server unavailable'));
	admit();
	await expect.element(page.getByText('Couldn’t check for an open visit')).toBeVisible();
	await expect.element(button('Admit patient')).not.toBeInTheDocument();
});
it('keeps the entry and links to the notes when a draft blocks it', async () => {
	admit();
	await page.getByLabelText('Reason for admission').fill('Severe malaria');
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ENCOUNTER_HAS_NOTE_DRAFTS'));
	await button('Admit patient').click();
	await expect.element(page.getByText('Finish the note draft first')).toBeVisible();
	await expect.element(page.getByLabelText('Reason for admission')).toHaveValue('Severe malaria');
	await button('Open notes').click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ encounter_uid: ids.visit, tab: 'notes' })
	);
});
it.each([
	['BED_GENDER_POLICY', /gender rule does not match this patient/],
	['BED_OCCUPIED', /That bed was just taken/]
])('removes the bed after %s and lets the user admit without one', async (code, message) => {
	admit();
	await page.getByLabelText('Reason for admission').fill('Severe malaria');
	await page.getByRole('combobox', { name: 'Bed (optional)' }).click();
	await page.getByRole('option', { name: 'Male ward · Bed 4' }).click();
	vi.mocked(server.post).mockRejectedValue(refusal(409, code));
	await button('Admit patient').click();
	await expect.element(page.getByText(message)).toBeVisible();
	await expect
		.element(page.getByRole('combobox', { name: 'Bed (optional)' }))
		.toHaveTextContent('Assign a bed later');
	await button('Admit patient').click();
	await vi.waitFor(() => expect(posts()).toHaveLength(2));
	expect(posts().map((call) => (call[1] as CreateAdmissionPayload).bed_uid)).toEqual([
		ids.bed,
		null
	]);
	expect(posts()[1][2]).not.toEqual(posts()[0][2]);
});
it('retries an unconfirmed admission with the same key', async () => {
	admit();
	await page.getByLabelText('Reason for admission').fill('Severe malaria');
	vi.mocked(server.post).mockRejectedValueOnce(new AxiosError('Network Error'));
	await button('Admit patient').click();
	await expect.element(page.getByText('We could not confirm this was saved')).toBeVisible();
	await expect.element(button('Admit patient')).toBeDisabled();
	vi.mocked(server.post).mockResolvedValue({
		data: { data: admission({ attending_uid: null, current_bed: null }) }
	});
	await button('Try again').click();
	await vi.waitFor(() => expect(posts()).toHaveLength(2));
	expect(posts()[1]).toEqual(posts()[0]);
});
it('asks before losing an entry', async () => {
	admit();
	await page.getByLabelText('Reason for admission').fill('Severe malaria');
	await button('Cancel').click();
	await expect.element(page.getByText('What you entered will be lost.')).toBeVisible();
	expect(stores.AppStore.toggleModals).not.toHaveBeenCalled();
	await button('Discard and close').click();
	expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({ name: 'ADMIT_MODAL', open: false });
});

const ended = (outcome: string) =>
	admission({
		status: 'discharged',
		discharge_disposition: outcome,
		discharged_by_uid: ids.actor,
		discharged_at: '2026-12-27T09:00:00Z',
		current_bed: null
	});
it('discharges home without a second check', async () => {
	discharge();
	await expect
		.element(page.getByText(/This ends the hospital stay and frees Bed 4 for cleaning/))
		.toBeVisible();
	await expect.element(button('Discharge patient')).toBeDisabled();
	await choose(/^Outcome/, 'Home');
	await expect.element(page.getByRole('checkbox')).not.toBeInTheDocument();
	vi.mocked(server.post).mockResolvedValue({ data: { data: ended('home') } });
	await button('Discharge patient').click();
	await vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({
			name: 'DISCHARGE_MODAL',
			open: false
		})
	);
	expect(posts()[0]).toEqual([
		`${base}/${uid(20)}/discharge`,
		{ discharge_disposition: 'home' },
		{ headers: { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f-]{36}$/) } }
	]);
});
it.each([
	['Deceased', 'Yes, Musa Garba has died.'],
	['Absconded', 'Yes, Musa Garba left without being discharged.'],
	['Against medical advice', 'Yes, Musa Garba is leaving against medical advice.']
])('asks for a second check before %s', async (outcome, confirmation) => {
	discharge();
	await choose(/^Outcome/, outcome);
	await expect.element(button('Discharge patient')).toBeDisabled();
	await page.getByRole('checkbox', { name: confirmation }).click();
	await expect.element(button('Discharge patient')).toBeEnabled();
	await choose(/^Outcome/, outcome === 'Deceased' ? 'Absconded' : 'Deceased');
	await expect.element(page.getByRole('checkbox')).not.toBeChecked();
	await expect.element(button('Discharge patient')).toBeDisabled();
});
it('names a note draft that blocks discharge and keeps the choice', async () => {
	discharge();
	await choose(/^Outcome/, 'Home');
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ENCOUNTER_HAS_NOTE_DRAFTS'));
	await button('Discharge patient').click();
	await expect.element(page.getByText('The patient was not discharged')).toBeVisible();
	await expect.element(page.getByRole('button', { name: 'Outcome: Home' })).toBeVisible();
	await button('Open notes').click();
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ encounter_uid: ids.stay, tab: 'notes' })
	);
	await button('Try again').click();
	await vi.waitFor(() => expect(posts()).toHaveLength(2));
});
it('repeats the same discharge after a lost connection', async () => {
	discharge();
	await choose(/^Outcome/, 'Home');
	vi.mocked(server.post).mockRejectedValue(new AxiosError('Network Error'));
	await button('Discharge patient').click();
	await expect.element(page.getByText('We could not confirm this was saved')).toBeVisible();
	vi.mocked(server.post).mockResolvedValue({ data: { data: ended('home') } });
	await button('Try again').click();
	await vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({
			name: 'DISCHARGE_MODAL',
			open: false
		})
	);
	expect(posts()).toHaveLength(2);
	expect(posts()[1]).toEqual(posts()[0]);
});
it('links to the open care sessions that block discharge', async () => {
	visits = [visit({ uid: uid(91), encounter_no: 'ENC/2026/000150' })];
	discharge();
	await choose(/^Outcome/, 'Home');
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ENCOUNTER_HAS_ACTIVE_SESSIONS'));
	await button('Discharge patient').click();
	await button('Open ENC/2026/000150').click();
	expect(vi.mocked(server.get).mock.lastCall?.[1]?.params).toMatchObject({
		part_of_encounter_uid: ids.stay,
		status: 'in_progress'
	});
	expect(stores.AppStore.toggleModals).toHaveBeenLastCalledWith(
		expect.objectContaining({ name: 'ENCOUNTER_DETAILS_MODAL', encounter_uid: uid(91) })
	);
	await button('Try again').click();
	await vi.waitFor(() => expect(posts()).toHaveLength(2));
	expect(posts()[1][2]).not.toEqual(posts()[0][2]);
});
it('stops when someone else already ended the stay', async () => {
	discharge();
	await choose(/^Outcome/, 'Home');
	vi.mocked(server.post).mockRejectedValue(
		refusal(409, 'CONFLICT', 'This admission has already been discharged.')
	);
	await button('Discharge patient').click();
	await expect.element(page.getByText(/This admission has already been discharged/)).toBeVisible();
	await expect.element(button('Discharge patient')).not.toBeInTheDocument();
});
it('shows no form when the permission is blocked', async () => {
	access.permissions.delete(PERMISSIONS.DISCHARGE_CREATE);
	discharge();
	await expect.element(page.getByText('Access changed')).toBeVisible();
	await expect.element(button('Discharge patient')).not.toBeInTheDocument();
});

const newDoctor = { uid: uid(92), display_name: 'Bola Ade' };
function changeDoctor(item = admission()) {
	access.permissions.add(PERMISSIONS.ADMISSIONS_UPDATE);
	vi.mocked(server.get).mockResolvedValue(
		list([{ uid: ids.doctor, display_name: 'Amina Bello' }, newDoctor])
	);
	modals.attendingModal = {
		tenantUid: ids.tenant,
		branchUid: ids.branch,
		timezone: 'Africa/Lagos',
		session: admissionSession(stores as unknown as RootStore),
		item
	};
	return render(Harness, { client, Content: AttendingModal });
}
async function chooseDoctor(name: string) {
	await page.getByRole('combobox', { name: 'New attending doctor', exact: true }).click();
	await page.getByRole('option', { name }).click();
}
it('changes the attending doctor, and refuses the same one', async () => {
	changeDoctor();
	await button('Change doctor').click();
	await expect.element(page.getByText('Choose a doctor.')).toBeVisible();
	await chooseDoctor('Amina Bello');
	await button('Change doctor').click();
	await expect.element(page.getByText('This is already the attending doctor.')).toBeVisible();
	expect(posts()).toHaveLength(0);
	await chooseDoctor('Bola Ade');
	vi.mocked(server.post).mockResolvedValue({
		data: { data: admission({ attending_uid: newDoctor.uid, attending: newDoctor }) }
	});
	await button('Change doctor').click();
	await vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({
			name: 'ATTENDING_MODAL',
			open: false
		})
	);
	expect(posts()[0]).toEqual([
		`${base}/${uid(20)}/attending`,
		{ attending_uid: newDoctor.uid, expected_attending_uid: ids.doctor },
		{ headers: { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f-]{36}$/) } }
	]);
});
it('asks to reload when someone else changed the attending doctor first', async () => {
	changeDoctor(admission({ attending_uid: null, attending: null }));
	await expect.element(page.getByText('Not assigned')).toBeVisible();
	await chooseDoctor('Bola Ade');
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ATTENDING_CHANGED'));
	await button('Change doctor').click();
	await expect.element(page.getByText(/Someone else changed the attending doctor/)).toBeVisible();
	expect(posts()[0][1]).toMatchObject({ expected_attending_uid: null });
	await expect.element(button('Change doctor')).not.toBeInTheDocument();
});
