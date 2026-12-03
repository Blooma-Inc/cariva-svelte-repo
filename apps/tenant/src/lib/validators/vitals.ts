import { z } from 'zod';

export const vitalFields = [
	{ key: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg', min: 0, max: 999999 },
	{ key: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg', min: 0, max: 999999 },
	{ key: 'pulse_rate', label: 'Heart rate', unit: 'beats/min', min: 0, max: 999999 },
	{ key: 'respiratory_rate', label: 'Respiratory rate', unit: 'breaths/min', min: 0, max: 999999 },
	{ key: 'temperature_c', label: 'Temperature', unit: '°C', min: -273.15, max: 999999 },
	{ key: 'spo2_percent', label: 'Oxygen saturation', unit: '%', min: 0, max: 100 },
	{ key: 'weight_kg', label: 'Weight', unit: 'kg', min: 0, max: 999999 },
	{ key: 'height_cm', label: 'Height', unit: 'cm', min: 0, max: 999999 }
] as const;

export const VitalsFormSchema = z
	.object({
		delayed_entry: z.boolean().default(false),
		specify_observer: z.boolean().default(false),
		measured_at: z.iso.datetime({ offset: true, error: 'Enter the measurement date and time.' }),
		performer_uid: z.union([z.literal(''), z.uuid('Select a valid observer.')]),
		...(Object.fromEntries(vitalFields.map(({ key }) => [key, z.string().trim()])) as Record<
			VitalMeasurement,
			z.ZodString
		>)
	})
	.superRefine((data, ctx) => {
		if (!vitalFields.some(({ key }) => data[key] !== ''))
			ctx.addIssue({
				code: 'custom',
				path: ['temperature_c'],
				message: 'Enter at least one measurement.'
			});
		for (const field of vitalFields) {
			const value = data[field.key];
			if (
				value &&
				(!/^[+-]?\d+(?:\.\d{1,2})?$/.test(value) ||
					!Number.isFinite(Number(value)) ||
					Number(value) < field.min ||
					Number(value) > field.max)
			)
				ctx.addIssue({
					code: 'custom',
					path: [field.key],
					message: `Enter a value from ${field.min} to ${field.max}, with at most two decimal places.`
				});
		}
		if (Boolean(data.systolic_bp) !== Boolean(data.diastolic_bp))
			ctx.addIssue({
				code: 'custom',
				path: [data.systolic_bp ? 'diastolic_bp' : 'systolic_bp'],
				message: 'Enter both blood pressure values.'
			});
	});

export type VitalsForm = z.infer<typeof VitalsFormSchema>;

export function vitalsPayload(input: VitalsForm): RecordVitalsPayload {
	const data = VitalsFormSchema.parse(input);
	return {
		measured_at: data.measured_at,
		...(data.performer_uid ? { performer_uid: data.performer_uid } : {}),
		...Object.fromEntries(
			vitalFields.filter(({ key }) => data[key] !== '').map(({ key }) => [key, data[key]])
		)
	};
}
