import { FACILITY } from '$lib/constants/api';
import server from './index';

export const postWard = async (branch_uid: string, payload: CreateWardPayload) =>
	await server.post<CarivaServerResp<WardItem>>(
		FACILITY.WARDS.replace(':branch_uid', branch_uid),
		payload
	);

export const patchWard = async (branch_uid: string, ward_uid: string, payload: UpdateWardPayload) =>
	await server.patch<CarivaServerResp<WardItem>>(
		`${FACILITY.WARDS.replace(':branch_uid', branch_uid)}/${ward_uid}`,
		payload
	);

export async function readyBed(branch_uid: string, bed_uid: string) {
	const path = `${FACILITY.BEDS.replace(':branch_uid', branch_uid)}/${bed_uid}`;
	const { status } = (await server.get<CarivaServerResp<BedItem>>(path)).data.data;
	if (status === 'cleaning')
		await server.patch<CarivaServerResp<BedItem>>(path, { status: 'in_service' });
	return status !== 'maintenance';
}
