import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/svelte-query';
import { AxiosError } from 'axios';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { doseSession } from '$lib/utils/doses';
import server from '$lib/requests';
import type { RootStore } from '$lib/store/index.svelte';
import Harness from '$lib/components/admissions/tests/harness.svelte';
import {
	access,
	ids,
	modals,
	refusal,
	stores,
	uid
} from '$lib/components/admissions/tests/fixtures';
import { createClient } from '$lib/components/beds/tests/fixtures';
import CorrectDoseModal from '../correct-dose-modal.svelte';
import { allergyList, grants, options, record } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => ({
	stores: (await import('$lib/components/admissions/tests/fixtures')).stores
}));
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({ toast: { success: vi.fn() } }));
let client: QueryClient;
let listRevision: number;
let loadAllergies: () => Promise<unknown>;
const save = page.getByRole('button', { name: 'Save correction', exact: true });
const replace = page.getByRole('checkbox', { name: 'Record the right entry now' });
const posts = () => vi.mocked(server.post).mock.calls;
const closed = () =>
	vi.waitFor(() =>
		expect(stores.AppStore.toggleModals).toHaveBeenCalledWith({
			name: 'DOSE_CORRECTION_MODAL',
			open: false
		})
	);
const wrong = record({ status: 'entered_in_error', revision: 2, allowed_actions: [] });
const reply = (_path: string, body: unknown) => {
	const { replacement } = body as CorrectDosePayload;
	return Promise.resolve({
		data: {
			data: {
				item: wrong,
				replayed: false,
				replacement: replacement && record({ ...replacement, uid: uid(61) } as Partial<DoseRecord>)
			}
		}
	});
};
function open(item = record()) {
	modals.doseCorrectionModal = {
		tenantUid: ids.tenant,
		branchUid: ids.branch,
		patientUid: ids.patient,
		patientName: 'Musa Garba',
		patientNo: 'CAR/SRH/0512',
		timezone: 'Africa/Lagos',
		session: doseSession(stores as unknown as RootStore),
		item
	};
	return render(Harness, { client, Content: CorrectDoseModal });
}
beforeEach(async () => {
	await page.viewport(1440, 1400);
	client = createClient();
	listRevision = 1;
	loadAllergies = async () => ({ data: { data: allergyList(listRevision) } });
	access.assigned = true;
	access.permissions = new Set(grants);
	vi.clearAllMocks();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/options')) return { data: { data: options } };
		if (path.endsWith('/allergies')) return loadAllergies();
		throw new Error(`Unexpected read: ${path}`);
	});
});
afterEach(() => client.clear());

it('marks the entry wrong and records the right one', async () => {
	vi.mocked(server.post).mockImplementation(reply as never);
	await open();
	await expect.element(page.getByText('Allergy: Penicillin')).toBeVisible();
	await page.getByLabelText('What was wrong?').fill('The patient had 1 tablet.');
	await page.getByLabelText('Dose given (tablets)').fill('1');
	await page.getByText('Smaller dose', { exact: true }).click();
	await save.click();
	await closed();
	expect(posts()[0][1]).toEqual({
		expected_revision: 1,
		reason: 'The patient had 1 tablet.',
		replacement: {
			expected_prescription_revision: 3,
			scheduled_for: '2026-12-28T05:00:00Z',
			outcome: 'given',
			occurred_at: '2026-12-28T05:05:00.000Z',
			dose_value: '1',
			dose_unit: 'tablet',
			route: 'oral',
			reason_code: 'partial_dose',
			note: null,
			allergies_acknowledged: false,
			allergy_list_revision: 1
		}
	});
});
it('says what is missing and sends nothing', async () => {
	await open();
	await expect.element(page.getByLabelText('Dose given (tablets)')).toBeVisible();
	await save.click();
	await expect.element(page.getByText('Say what was wrong.')).toBeVisible();
	await page.getByLabelText('What was wrong?').fill('Wrong.');
	await save.click();
	await expect
		.element(page.getByText('This is the same as the entry you are correcting.'))
		.toBeVisible();
	await page.getByLabelText('Dose given (tablets)').fill('3');
	await save.click();
	await expect.element(page.getByText(/The order is for 2 tablets/)).toBeVisible();
	expect(posts()).toHaveLength(0);
});
it('marks an entry wrong without a new one', async () => {
	vi.mocked(server.post).mockImplementation(reply as never);
	await open();
	await page.getByLabelText('What was wrong?').fill('Entered for the wrong patient.');
	await replace.click();
	await save.click();
	await closed();
	expect(posts()[0][1]).toMatchObject({ replacement: null });
});
it('lets someone who cannot record doses only mark the entry wrong', async () => {
	access.permissions.delete(PERMISSIONS.MEDICATION_ADMINISTRATIONS_RECORD);
	await open();
	await expect.element(page.getByLabelText('What was wrong?')).toBeVisible();
	expect(replace.query()).toBeNull();
	await expect.element(save).toBeEnabled();
});
it('asks for the allergy check when the server says that the list changed', async () => {
	vi.mocked(server.post).mockImplementationOnce(() => {
		listRevision = 2;
		return Promise.reject(refusal(409, 'ADMINISTRATION_ALLERGIES_CHANGED'));
	});
	await open();
	await page.getByLabelText('What was wrong?').fill('The patient had 1 tablet.');
	await page.getByLabelText('Dose given (tablets)').fill('1');
	await page.getByText('Smaller dose', { exact: true }).click();
	await save.click();
	await expect.element(page.getByText(/Nothing was saved. The allergies changed/)).toBeVisible();
	vi.mocked(server.post).mockImplementation(reply as never);
	await save.click();
	await expect.element(page.getByText('Check the allergies first.')).toBeVisible();
	expect(posts()).toHaveLength(1);
	await page.getByRole('checkbox', { name: /I have checked these allergies/ }).click();
	await save.click();
	await closed();
	expect(posts()[1][1]).toMatchObject({
		replacement: { allergies_acknowledged: true, allergy_list_revision: 2 }
	});
});
it('does not offer a new entry when the allergies cannot be loaded', async () => {
	loadAllergies = async () => {
		throw new AxiosError('Network Error');
	};
	await open();
	await expect.element(page.getByText('Couldn’t check the allergies')).toBeVisible();
	await expect.element(save).toBeDisabled();
	loadAllergies = async () => ({ data: { data: allergyList(listRevision) } });
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(page.getByLabelText('Dose given (tablets)')).toBeVisible();
});
it('retries an unconfirmed correction with the same key and details', async () => {
	vi.mocked(server.post).mockRejectedValueOnce(new AxiosError('Network Error'));
	await open();
	await page.getByLabelText('What was wrong?').fill('Entered for the wrong patient.');
	await replace.click();
	await save.click();
	await expect.element(page.getByLabelText('What was wrong?')).toBeDisabled();
	vi.mocked(server.post).mockImplementation(reply as never);
	await page.getByRole('button', { name: 'Try again' }).click();
	await closed();
	expect(posts()[1]).toEqual(posts()[0]);
});
it('says that an old entry can still be marked wrong when a new one is refused', async () => {
	vi.mocked(server.post).mockRejectedValueOnce(refusal(409, 'ENCOUNTER_NOT_IN_PROGRESS'));
	await open(record({ encounter_uid: ids.visit, admission_uid: null }));
	await page.getByLabelText('What was wrong?').fill('The patient had 1 tablet.');
	await page.getByLabelText('Dose given (tablets)').fill('1');
	await page.getByText('Smaller dose', { exact: true }).click();
	await save.click();
	await expect.element(page.getByText('To mark the entry wrong')).toBeVisible();
	vi.mocked(server.post).mockResolvedValue({
		data: { data: { item: { ...wrong, encounter_uid: ids.visit }, replacement: null } }
	});
	await replace.click();
	await save.click();
	await closed();
	expect(posts()[1][1]).toMatchObject({ replacement: null });
});
it('stops when someone else changed the entry', async () => {
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ADMINISTRATION_REVISION_CONFLICT'));
	await open();
	await page.getByLabelText('What was wrong?').fill('Entered for the wrong patient.');
	await replace.click();
	await save.click();
	await expect.element(page.getByText(/Someone else changed this entry/).first()).toBeVisible();
	expect(save.query()).toBeNull();
});
