export type InvestigationResultDraft = {
	value: string;
	unit: string;
	comparator: string;
	absent: string;
	interpretation: string;
	range: string;
	low: string;
	high: string;
	text: string;
	applicability: string;
	method: string;
};

export function investigationResultDraft(
	definition: InvestigationComponentDefinition,
	result?: InvestigationComponentResultOutput | null
): InvestigationResultDraft {
	const unit = result?.quantity?.unit ?? result?.reference_interval.unit;
	return {
		value: result?.quantity
			? String(result.quantity.value)
			: (result?.coded_value ?? result?.text_value ?? ''),
		unit: unit
			? String(
					definition.quantity?.units.findIndex((item) => sameInvestigationUnit(item, unit)) ?? -1
				)
			: '',
		comparator: result?.quantity?.comparator ?? '',
		absent: result?.data_absent_reason ?? '',
		interpretation: result?.interpretation ?? 'not_assessed',
		range: result?.reference_interval.state ?? 'unavailable',
		low: result?.reference_interval.low == null ? '' : String(result.reference_interval.low),
		high: result?.reference_interval.high == null ? '' : String(result.reference_interval.high),
		text: result?.reference_interval.text ?? '',
		applicability: result?.reference_interval.applicability ?? '',
		method: result?.reference_interval.method ?? ''
	};
}

export function sameInvestigationUnit(a: InvestigationUnit, b: InvestigationUnit) {
	return a.code === b.code && a.system === b.system && a.display === b.display;
}

export function investigationResultPayload(
	definition: InvestigationComponentDefinition,
	draft: InvestigationResultDraft
): InvestigationComponentResultInput | null {
	if (!draft.absent && !draft.value.trim()) return null;
	const unit = draft.unit === '' ? undefined : definition.quantity?.units[Number(draft.unit)];
	const range: InvestigationReferenceIntervalInput =
		draft.range === 'provided'
			? {
					state: 'provided',
					low: draft.low.trim() || null,
					high: draft.high.trim() || null,
					unit: unit ?? null,
					text: draft.text.trim() || null,
					applicability: draft.applicability.trim() || null,
					method: draft.method.trim() || null
				}
			: { state: 'unavailable' };
	const base = {
		component_code: definition.code,
		reference_interval: range,
		interpretation: draft.interpretation as InvestigationComponentResultInput['interpretation']
	};
	if (draft.absent)
		return {
			...base,
			data_absent_reason: draft.absent as InvestigationComponentResultInput['data_absent_reason']
		};
	if (definition.value_type === 'quantity') {
		if (!unit) throw new Error(`Select a unit for ${definition.display}.`);
		return {
			...base,
			quantity: {
				value: draft.value.trim(),
				unit,
				comparator: draft.comparator ? (draft.comparator as '<' | '<=' | '>' | '>=') : null
			}
		};
	}
	return definition.value_type === 'coded'
		? { ...base, coded_value: draft.value }
		: { ...base, text_value: draft.value.trim() };
}
