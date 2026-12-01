import { expect, it } from 'vitest';
import {
	correctionDateBounds,
	tenantCorrectionPage,
	tenantCorrectionParams
} from './tenant-correction-requests';

const patientUid = '11111111-1111-4111-8111-111111111111';
const summary = {
	uid: '22222222-2222-4222-8222-222222222222',
	patient_uid: patientUid,
	status: 'pending',
	origin: 'tenant',
	created_at: '2026-11-30T10:00:00Z',
	decided_at: null,
	patient: { uid: patientUid, display_name: 'Test Patient', patient_no: 'CAR-001' },
	changed_fields: ['first_name', 'nin'],
	decision_reason: null,
	submitted_by: null,
	allowed_actions: ['view']
};
it('keeps private proposal data out of tenant collection summaries', () => {
	const result = tenantCorrectionPage.parse({
		items: [{ ...summary, changes: { nin: 'private' }, proposal_hash: 'secret' }],
		total: 1,
		offset: 0,
		limit: 20
	});
	expect(result.items[0]).toEqual(summary);
	expect(JSON.stringify(result)).not.toContain('private');
});
it('rejects inconsistent patient summaries and undocumented review states', () => {
	for (const item of [
		{ ...summary, patient_uid: summary.uid },
		{ ...summary, status: 'under_review' }
	]) {
		expect(
			tenantCorrectionPage.safeParse({ items: [item], total: 1, offset: 0, limit: 20 }).success
		).toBe(false);
	}
});
it('validates collection filters before sending requests', () => {
	const base = { offset: 0, limit: 20 };
	expect(tenantCorrectionParams.parse(base)).toEqual(base);
	for (const extra of [
		{ q: 'a'.repeat(201) },
		{ patient_uid: 'invalid' },
		{ created_from: '2026-11-30T00:00:00' },
		{ created_from: '2026-12-02T00:00:00Z', created_to: '2026-12-01T23:59:59Z' },
		{ limit: 101 }
	]) {
		expect(tenantCorrectionParams.safeParse({ ...base, ...extra }).success).toBe(false);
	}
});
it('includes the entire selected local days and handles daylight-saving transitions', () => {
	expect(correctionDateBounds('2026-11-30', '2026-11-30', 'Africa/Lagos')).toEqual({
		created_from: '2026-11-29T23:00:00.000Z',
		created_to: '2026-11-30T22:59:59.999Z'
	});
	expect(correctionDateBounds('2026-03-08', '2026-03-08', 'America/New_York')).toEqual({
		created_from: '2026-03-08T05:00:00.000Z',
		created_to: '2026-03-09T03:59:59.999Z'
	});
	expect(correctionDateBounds('', '', 'Africa/Lagos')).toEqual({
		created_from: undefined,
		created_to: undefined
	});
});
