import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/svelte-query';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { PERMISSIONS } from '$lib/configs/permissions';
import { AppModals } from '$lib/store/app/modal-types';
import { stores } from '$lib/store/index.svelte';
import server from '$lib/requests';
import ModalBank from '$lib/components/modal-bank.svelte';
import Harness from './harness.svelte';
import { access, admission, ids, list, refusal, uid, visit } from './fixtures';
import '../../../../routes/layout.css';

vi.mock('$lib/store/index.svelte', async () => {
	const { default: AppStore } = await import('$lib/store/app/index.svelte');
	const { ids, stores } = await import('./fixtures');
	const app = new AppStore({} as never);
	app.currentTenant = { uid: ids.tenant };
	return { stores: { ...stores, AppStore: app, EncounterStore: {} } };
});
vi.mock('$lib/requests', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const app = stores.AppStore;
const button = (name: string) => page.getByRole('button', { name, exact: true });
const sheet = (name: string) => page.getByRole('dialog', { name });
let client: QueryClient;
let record: EncounterItem;
const summary = { uid: ids.patient, display_name: 'Musa Garba', patient_no: 'CAR/SRH/0512' };
const stay = () => visit({ uid: ids.stay, encounter_class: 'inpatient' });
function openEncounter(item: EncounterItem) {
	record = {
		...item,
		patient: summary,
		patient_tenant_link_uid: uid(50),
		allowed_actions: [],
		encounter_types: [],
		appointment_uids: []
	} as unknown as EncounterItem;
	app.toggleModals({
		name: AppModals.ENCOUNTER_DETAILS_MODAL,
		open: true,
		branch_uid: ids.branch,
		encounter_uid: item.uid
	});
}
beforeEach(async () => {
	await page.viewport(1440, 900);
	client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
	access.assigned = true;
	access.permissions = new Set([
		PERMISSIONS.ADMISSIONS_READ,
		PERMISSIONS.ADMISSIONS_CREATE,
		PERMISSIONS.DISCHARGE_CREATE,
		PERMISSIONS.ENCOUNTERS_READ,
		PERMISSIONS.ENCOUNTERS_CLOSE,
		PERMISSIONS.CLINICAL_NOTES_READ
	]);
	app.toggleModals();
	vi.mocked(server.get).mockReset();
	vi.mocked(server.post).mockReset();
	vi.mocked(server.get).mockImplementation(async (path) => {
		if (path.endsWith('/context'))
			return {
				data: { data: { uid: ids.branch, name: 'Surulere branch', timezone: 'Africa/Lagos' } }
			};
		if (path.endsWith('/clinical-notes')) return list([]);
		if (path.startsWith('/admissions/')) return list([admission()]);
		if (path.endsWith(record.uid)) return { data: { data: record } };
		return list([record]);
	});
	render(Harness, { client, Content: ModalBank });
});
afterEach(() => client.clear());

it('offers Admit on an open visit and returns to the visit on Cancel', async () => {
	openEncounter(visit());
	await button('Admit patient').click();
	await expect
		.element(sheet('Admit patient').getByText('This completes the current visit', { exact: false }))
		.toBeVisible();
	await expect.element(sheet('Encounter details')).not.toBeInTheDocument();
	await button('Cancel').click();
	await expect.element(sheet('Encounter details')).toBeVisible();
	await expect.element(sheet('Admit patient')).not.toBeInTheDocument();
});
it.each([
	['admissions.create is blocked', visit(), PERMISSIONS.ADMISSIONS_CREATE],
	['the visit is closed', visit({ status: 'completed' }), ''],
	['it is a care session', visit({ part_of_encounter_uid: ids.stay }), ''],
	['it is already a hospital stay', stay(), '']
])('hides Admit when %s', async (_reason, item, blocked) => {
	access.permissions.delete(blocked);
	openEncounter(item);
	await expect.element(sheet('Encounter details').getByText('Musa Garba')).toBeVisible();
	await expect.element(button('Admit patient')).not.toBeInTheDocument();
});
it('offers Discharge in the stay, only with the permission', async () => {
	openEncounter(stay());
	await button('Discharge patient').click();
	await expect.element(sheet('Discharge patient')).toHaveTextContent('Male ward · Bed 4');
	app.toggleModals();
	client.clear();
	access.permissions.delete(PERMISSIONS.DISCHARGE_CREATE);
	openEncounter(stay());
	await expect.element(sheet('Encounter details').getByText('Musa Garba')).toBeVisible();
	await expect.element(button('Discharge patient')).not.toBeInTheDocument();
});
it('keeps a blocked discharge as it was while the notes are open on top', async () => {
	openEncounter(stay());
	await button('Discharge patient').click();
	await page.getByRole('button', { name: /^Outcome/ }).click();
	await page.getByRole('option', { name: 'Home' }).click();
	vi.mocked(server.post).mockRejectedValue(refusal(409, 'ENCOUNTER_HAS_NOTE_DRAFTS'));
	await button('Discharge patient').click();
	await button('Open notes').click();
	await expect.element(page.getByText('No clinical notes yet')).toBeVisible();
	app.toggleModals({ name: AppModals.ENCOUNTER_DETAILS_MODAL, open: false });
	await expect.element(sheet('Encounter details')).not.toBeInTheDocument();
	await expect.element(page.getByRole('button', { name: 'Outcome: Home' })).toBeVisible();
	await expect.element(button('Try again')).toBeEnabled();
});
