import { z } from 'zod';

export class InvestigationRefreshError extends Error {}

const revision = z.number().int().min(1);
export const InvestigationCatalogueQuerySchema = z.object({
	q: z
		.string()
		.trim()
		.max(200)
		.refine((value) => !value || value.length >= 2),
	limit: z.number().int().min(1).max(100),
	offset: z.number().int().min(0)
});

export const InvestigationOrderSchema = z.strictObject({
	test_uid: z.uuid('Choose a test from the catalogue.'),
	test_version: z
		.string()
		.min(1)
		.max(80)
		.regex(/^[A-Za-z0-9_.-]+$/),
	expected_catalogue_revision: revision,
	expected_availability_revision: revision.nullable().optional(),
	indication: z.string().trim().min(1, 'Enter the clinical indication.').max(2000),
	priority: z.enum(['routine', 'urgent']),
	collection_instructions: z.string().trim().max(2000).nullable().optional(),
	replaces_order_uid: z.uuid().nullable().optional()
});

export const InvestigationCancelSchema = z.strictObject({
	expected_revision: revision,
	reason: z.string().trim().min(1, 'Enter a cancellation reason.').max(2000)
});

export function validateInvestigationSelection(
	payload: InvestigationCreateOrder,
	item: InvestigationCatalogueItem
) {
	if (
		!item.is_active ||
		!item.is_selectable ||
		item.uid !== payload.test_uid ||
		item.definition.version !== payload.test_version ||
		item.revision !== payload.expected_catalogue_revision ||
		(item.is_shared &&
			(!item.availability_uid ||
				!item.availability_revision ||
				item.availability_revision !== payload.expected_availability_revision))
	)
		throw new InvestigationRefreshError(
			'The selected test or tenant offering changed. Refresh the catalogue.'
		);
}
