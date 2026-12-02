import { expect, it } from 'vitest';
import { vitalFields, VitalsFormSchema, vitalsPayload, type VitalsForm } from './vitals';

function input(values: Partial<VitalsForm> = {}): VitalsForm {
	return {
		...Object.fromEntries(vitalFields.map(({ key }) => [key, ''])),
		measured_at: '2026-12-02T00:15:00+01:00',
		performer_uid: '',
		...values
	} as VitalsForm;
}

it('preserves decimal strings and omits unmeasured fields and unspecified observers', () => {
	expect(vitalsPayload(input({ temperature_c: '37.20' }))).toEqual({
		measured_at: '2026-12-02T00:15:00+01:00',
		temperature_c: '37.20'
	});
});
it('requires a measurement and both blood pressure components when either is entered', () => {
	expect(VitalsFormSchema.safeParse(input()).success).toBe(false);
	expect(VitalsFormSchema.safeParse(input({ systolic_bp: '120' })).success).toBe(false);
	expect(
		VitalsFormSchema.safeParse(input({ systolic_bp: '120', diastolic_bp: '80' })).success
	).toBe(true);
});
it.each(['NaN', 'Infinity', '1e2', '37.123', '-1', '100.01'])(
	'rejects invalid oxygen saturation %s',
	(value) => {
		expect(VitalsFormSchema.safeParse(input({ spo2_percent: value })).success).toBe(false);
	}
);
it('accepts zero as an entered value and keeps technical validation separate from clinical interpretation', () => {
	expect(vitalsPayload(input({ pulse_rate: '0' })).pulse_rate).toBe('0');
	expect(VitalsFormSchema.safeParse(input({ temperature_c: '50' })).success).toBe(true);
});
it('requires an offset-aware measurement time', () => {
	expect(
		VitalsFormSchema.safeParse(input({ temperature_c: '37', measured_at: '2026-12-02T00:15:00' }))
			.success
	).toBe(false);
});

it('keeps optional entry controls out of the backend payload', () => {
	expect(
		vitalsPayload(input({ temperature_c: '36.70', delayed_entry: true, specify_observer: true }))
	).toEqual({ measured_at: '2026-12-02T00:15:00+01:00', temperature_c: '36.70' });
});
