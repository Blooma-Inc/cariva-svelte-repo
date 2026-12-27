import { expect, it } from 'vitest';
import { bedName, bedState, sortBeds, wardRule } from './beds';

const bed = (over: Partial<BedItem> = {}) =>
	({
		uid: 'bed-a',
		label: 'Bed 1',
		status: 'in_service',
		is_active: true,
		is_occupied: false,
		is_available: true,
		...over
	}) as BedItem;

it.each([
	[bed(), true, 'available'],
	[bed({ is_occupied: true, status: 'cleaning' }), true, 'occupied'],
	[bed({ status: 'cleaning', is_available: false }), true, 'cleaning'],
	[bed({ status: 'maintenance', is_available: false }), true, 'maintenance'],
	[bed({ is_active: false }), true, 'inactive'],
	[bed(), false, 'inactive'],
	[bed({ status: 'quarantine' as BedStatus, is_available: false }), true, 'unavailable']
])('names the state of a bed', (item, active, state) => {
	expect(bedState(item, active)).toBe(state);
});
it('writes plain numbers as a bed name and leaves other labels alone', () => {
	expect(['4', 'B12', 'Bed 4', 'Cot 3'].map(bedName)).toEqual([
		'Bed 4',
		'Bed B12',
		'Bed 4',
		'Cot 3'
	]);
});
it('sorts by number and drops repeated beds', () => {
	const beds = [
		bed({ uid: 'c', label: 'Bed 10' }),
		bed({ uid: 'b', label: 'Bed 2' }),
		bed({ uid: 'b', label: 'Bed 2' })
	];
	expect(sortBeds(beds).map((item) => item.label)).toEqual(['Bed 2', 'Bed 10']);
});
it('states the rule of a ward', () => {
	expect(wardRule({ name: 'Male ward', gender_policy: 'male' })).toBe(
		'Male ward is for male patients'
	);
	expect(wardRule(undefined)).toBe('This ward has a gender rule');
});
