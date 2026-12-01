import { z } from 'zod';
import { parseDate } from '@internationalized/date';

const status = z.enum(['pending', 'approved', 'rejected', 'cancelled']);
export const tenantCorrectionParams = z
	.object({
		q: z.string().max(200).optional(),
		patient_uid: z.uuid().optional(),
		status: status.optional(),
		created_from: z.iso.datetime({ offset: true }).optional(),
		created_to: z.iso.datetime({ offset: true }).optional(),
		offset: z.number().int().min(0),
		limit: z.number().int().min(1).max(100)
	})
	.refine(
		(value) =>
			!value.created_from ||
			!value.created_to ||
			Date.parse(value.created_from) <= Date.parse(value.created_to)
	);
export type TenantCorrectionParams = z.infer<typeof tenantCorrectionParams>;

export const tenantCorrectionPage = z.object({
	items: z.array(
		z
			.object({
				uid: z.uuid(),
				patient_uid: z.uuid(),
				status,
				origin: z.literal('tenant').default('tenant'),
				created_at: z.iso.datetime({ offset: true }),
				decided_at: z.iso.datetime({ offset: true }).nullable(),
				patient: z.object({ uid: z.uuid(), display_name: z.string(), patient_no: z.string() }),
				changed_fields: z.array(
					z.enum(['first_name', 'last_name', 'other_name', 'date_of_birth', 'gender', 'nin'])
				),
				decision_reason: z.string().nullable(),
				submitted_by: z.object({ uid: z.uuid(), display_name: z.string() }).nullable(),
				allowed_actions: z.array(z.literal('view')).default([])
			})
			.refine((item) => item.patient_uid === item.patient.uid)
	),
	total: z.number().int().min(0),
	offset: z.number().int().min(0),
	limit: z.number().int().min(1).max(100)
});
export type TenantCorrectionSummary = z.infer<typeof tenantCorrectionPage>['items'][number];

export function correctionDateBounds(start: string, end: string, timezone: string) {
	return {
		created_from: start ? parseDate(start).toDate(timezone).toISOString() : undefined,
		created_to: end
			? new Date(parseDate(end).add({ days: 1 }).toDate(timezone).getTime() - 1).toISOString()
			: undefined
	};
}
