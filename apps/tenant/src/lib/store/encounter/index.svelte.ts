import { z } from 'zod';
import server from '$lib/requests';
import { encounters } from '$lib/hooks/encounters/fetch-key-factory';
import {
	canPerformEncounter,
	encounterViewer,
	encounterBranch
} from '$lib/utils/encounter-workspace';
import { PERMISSIONS } from '$lib/configs/permissions';
import { postEncounter } from '$lib/requests/encounter';
import { parseError } from '$lib/utils/errorHandler';
import initializer from '$lib/utils/initializers';
import { toast } from '@cariva/ui/components/toast/index.js';
import type { RootStore } from '../index.svelte';

const INIT_IS_LOADING = {
	isEncounterLoading: false
};

class EncounterStore {
	rootStore: RootStore;
	actionLoading = $state(false);
	actionError = $state('');
	async perform(
		branch: string,
		item: EncounterItem,
		action: EncounterAction,
		practitioner?: string
	) {
		if (this.actionLoading) return false;
		this.actionError = '';
		const tenant = this.rootStore.AppStore.currentTenant.uid ?? '';
		const viewer = encounterViewer(this.rootStore);
		const allowed = (record: EncounterItem) =>
			tenant === this.rootStore.AppStore.currentTenant.uid &&
			viewer === encounterViewer(this.rootStore) &&
			canPerformEncounter(this.rootStore, branch, record, action);
		if (
			!allowed(item) ||
			(action === 'assign_practitioner' && !z.uuid().safeParse(practitioner).success)
		) {
			this.actionError = 'This action is unavailable or its details are invalid.';
			return false;
		}
		this.actionLoading = true;
		try {
			const meta = encounters.workspace(tenant, branch, 'detail', {}, item.uid);
			const latest = (await server.get<CarivaServerResp<EncounterItem>>(meta.path)).data.data;
			if (latest.uid !== item.uid || !allowed(latest)) {
				this.actionError =
					'This encounter or your permissions changed. Review the refreshed details.';
				return false;
			}
			const { path } = encounters.mutation(tenant, branch, item.uid, action);
			const payload =
				action === 'assign_practitioner'
					? { primary_practitioner_uid: practitioner }
					: { status: action === 'complete' ? 'completed' : 'discontinued' };
			await server.patch(path, payload);
			if (!allowed(latest)) return false;
			toast.success('Encounter updated.');
			return true;
		} catch (error) {
			this.actionError = parseError(error);
			return false;
		} finally {
			this.actionLoading = false;
		}
	}

	loaders = $state({ ...INIT_IS_LOADING });
	errors = $state(initializer(this.loaders, ''));

	constructor(rootStore: RootStore) {
		this.rootStore = rootStore;
	}

	async createEncounter(
		branch_uid: string,
		payload: CreateEncounterPayload,
		cb?: (item: EncounterItem) => void
	) {
		if (this.loaders.isEncounterLoading) return;
		this.loaders.isEncounterLoading = true;
		this.errors.isEncounterLoading = '';
		const tenant = this.rootStore.AppStore.currentTenant.uid;
		const viewer = encounterViewer(this.rootStore);
		const allowed = () =>
			tenant === this.rootStore.AppStore.currentTenant.uid &&
			viewer === encounterViewer(this.rootStore) &&
			encounterBranch(this.rootStore)?.branch_uid === branch_uid &&
			this.rootStore.PermissionStore.can(PERMISSIONS.ENCOUNTERS_CREATE);
		if (!allowed()) {
			this.errors.isEncounterLoading = 'Your encounter access or branch session changed.';
			this.loaders.isEncounterLoading = false;
			return;
		}
		try {
			const res = await postEncounter(branch_uid, payload);
			const item = res.data.data;
			if (
				!allowed() ||
				item.tenant_uid !== tenant ||
				item.branch_uid !== branch_uid ||
				item.patient_uid !== payload.patient_uid
			)
				return;
			toast.success(`Encounter ${item.encounter_no} created.`);
			cb?.(item);
		} catch (error) {
			this.errors.isEncounterLoading = parseError(error);
		} finally {
			this.loaders.isEncounterLoading = false;
		}
	}
}

export default EncounterStore;
