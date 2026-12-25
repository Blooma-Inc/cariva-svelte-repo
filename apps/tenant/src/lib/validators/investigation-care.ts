import { z } from 'zod';
import { sameInvestigationUnit } from '$lib/utils/investigation-results';
export class InvestigationInputError extends Error {}

const revision = z.number().int().min(1);
const reason = z.string().trim().min(1, 'Enter a reason.').max(2000);
const timestamp = z.iso
	.datetime({ offset: true })
	.refine((value) => Date.parse(value) <= Date.now(), 'Time cannot be in the future.');
const orderRevision = z.strictObject({ expected_revision: revision });
const reportRevision = z.strictObject({
	expected_order_revision: revision,
	expected_report_revision: revision
});
const unit = z.strictObject({
	code: z.string().min(1).max(200),
	display: z.string().min(1).max(200),
	system: z.enum(['http://unitsofmeasure.org', 'urn:cariva:investigation-unit'])
});
export const interpretations = [
	'unknown',
	'not_assessed',
	'normal',
	'abnormal',
	'high',
	'low',
	'critical',
	'indeterminate'
] as const;
export const absenceReasons = [
	'unknown',
	'not-asked',
	'not-performed',
	'error',
	'masked',
	'not-applicable'
] as const;
const decimal = z
	.union([z.string(), z.number()])
	.transform(String)
	.refine(
		(value) => /^[+-]?\d{1,16}(?:\.\d{1,8})?$/.test(value),
		'Enter a finite decimal with at most 16 integer and 8 decimal digits.'
	);
const interval = z.strictObject({
	state: z.enum(['unavailable', 'provided']),
	low: decimal.nullable().optional(),
	high: decimal.nullable().optional(),
	unit: unit.nullable().optional(),
	text: reason.nullable().optional(),
	applicability: reason.nullable().optional(),
	method: z.string().trim().min(1).max(200).nullable().optional()
});
const component = z
	.strictObject({
		component_code: z.string().min(1).max(80),
		quantity: z
			.strictObject({
				value: decimal,
				unit,
				comparator: z.enum(['<', '<=', '>', '>=']).nullable().optional()
			})
			.nullable()
			.optional(),
		coded_value: z.string().min(1).max(80).nullable().optional(),
		text_value: reason.nullable().optional(),
		data_absent_reason: z.enum(absenceReasons).nullable().optional(),
		reference_interval: interval,
		interpretation: z.enum(interpretations).default('not_assessed')
	})
	.refine(
		(value) =>
			[value.quantity, value.coded_value, value.text_value, value.data_absent_reason].filter(
				(item) => item != null
			).length === 1,
		'Supply exactly one result value or absence reason.'
	);
export const InvestigationReportContentSchema = z.strictObject({
	specimen_uid: z.uuid().nullable().optional(),
	performed_at: timestamp,
	performer_uid: z.uuid(),
	performer_attested: z.literal(true),
	performed_in_source_branch: z.literal(true),
	performing_laboratory: z.string().trim().min(1).max(200),
	components: z.array(component).max(100).default([]),
	conclusion: z.string().trim().max(2000).nullable().optional(),
	interpretation: z.enum(interpretations).default('not_assessed')
});
export const investigationCareSchemas = {
	accept: orderRevision,
	collect: orderRevision
		.extend({
			specimen_type: z.string().min(1).max(80),
			collected_at: timestamp,
			collected_by_self: z.boolean(),
			collector_uid: z.uuid().nullable().optional(),
			notes: z.string().trim().max(2000).nullable().optional()
		})
		.refine((value) => value.collected_by_self !== !!value.collector_uid, {
			path: ['collector_uid'],
			error: 'Choose who collected the specimen.'
		}),
	not_performed: orderRevision.extend({
		reason,
		kind: z.enum(['unable_to_perform', 'specimen_rejected'])
	}),
	draft_create: z.strictObject({
		expected_order_revision: revision,
		content: InvestigationReportContentSchema
	}),
	draft_update: reportRevision.extend({ content: InvestigationReportContentSchema }),
	report_release: reportRevision,
	report_correct: reportRevision.extend({ reason }),
	report_withdraw: reportRevision.extend({ reason }),
	report_review: reportRevision.extend({
		follow_up_note: z.string().trim().max(2000).nullable().optional()
	})
};

function scaled(value: string | number) {
	const text = decimal.parse(value);
	const negative = text.startsWith('-');
	const [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.');
	return BigInt(whole + fraction.padEnd(8, '0')) * (negative ? -1n : 1n);
}
function fail(message: string): never {
	throw new InvestigationInputError(message);
}
export function validateInvestigationContent(
	content: InvestigationReportContentInput | InvestigationReportContentOutput,
	order: InvestigationOrderItem,
	releasing = false
) {
	InvestigationReportContentSchema.parse(content);
	if (Date.parse(content.performed_at) < Date.parse(order.requester.at))
		fail('Performance cannot precede the order.');
	if (
		order.test.definition.specimen_required
			? !order.specimen ||
				content.specimen_uid !== order.specimen.uid ||
				Date.parse(content.performed_at) < Date.parse(order.specimen.collected_at)
			: !!content.specimen_uid
	)
		fail('Check the recorded specimen and performance time.');
	const results = content.components ?? [];
	if (new Set(results.map((item) => item.component_code)).size !== results.length)
		fail('A result component can only be supplied once.');
	for (const result of results) {
		const definition = order.test.definition.components.find(
			(item) => item.code === result.component_code
		);
		if (!definition) fail('Result components must come from the saved test definition.');
		if (result.data_absent_reason) {
			if (
				!['unknown', 'not_assessed', 'indeterminate'].includes(
					result.interpretation ?? 'not_assessed'
				)
			)
				fail('An absent value cannot be labelled normal, abnormal or critical.');
		} else if (definition.value_type === 'quantity') {
			const rule = definition.quantity;
			const quantity = result.quantity;
			if (
				!rule ||
				!quantity ||
				!rule.units.some((item) => sameInvestigationUnit(item, quantity.unit))
			)
				fail('Choose a permitted quantity unit.');
			const value = decimal.parse(quantity.value);
			if (
				(value.split('.')[1]?.replace(/0+$/, '').length ?? 0) > rule.decimal_places ||
				(quantity.comparator && !rule.comparators?.includes(quantity.comparator))
			)
				fail('Check quantity precision and comparator.');
			if (
				(rule.minimum != null && scaled(value) < scaled(rule.minimum)) ||
				(rule.maximum != null && scaled(value) > scaled(rule.maximum))
			)
				fail('Quantity is outside the test definition’s acceptance bounds.');
		} else if (
			definition.value_type === 'coded'
				? !definition.choices?.some((choice) => choice.code === result.coded_value)
				: !result.text_value || result.text_value.length > (definition.text_max_length ?? 0)
		)
			fail('Enter a value of the declared component type.');
		const range = result.reference_interval;
		if (
			range.state === 'unavailable' &&
			[range.low, range.high, range.unit, range.text, range.applicability, range.method].some(
				(value) => value != null
			)
		)
			fail('Unavailable reference intervals cannot include range metadata.');
		if (range.state === 'provided') {
			if (range.low == null && range.high == null && !range.text)
				fail('Supply bounds or reference text.');
			if ((range.low != null || range.high != null) && !range.unit)
				fail('Numeric reference intervals need a unit.');
			if (range.low != null && range.high != null && scaled(range.low) > scaled(range.high))
				fail('Reference interval low cannot exceed high.');
			if (
				definition.value_type !== 'quantity' &&
				(range.low != null || range.high != null || range.unit)
			)
				fail('Non-quantity reference intervals must be textual.');
			if (
				range.unit &&
				(!definition.quantity?.units.some((item) => sameInvestigationUnit(item, range.unit!)) ||
					(result.quantity && !sameInvestigationUnit(range.unit, result.quantity.unit)))
			)
				fail('Reference interval and result units must match.');
		}
	}
	if (
		releasing &&
		(order.test.definition.components.some(
			(item) => item.required && !results.some((result) => result.component_code === item.code)
		) ||
			!results.some((item) => !item.data_absent_reason))
	)
		fail('Release needs every required component and at least one measured result.');
}
