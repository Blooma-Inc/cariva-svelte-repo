import { expect, it } from 'vitest';
import {
	correctionStatusLabels,
	correctionFieldSummary,
	correctionDate
} from './identity-corrections';
it('labels the documented pending state without claiming a review has started', () => {
	expect(correctionStatusLabels.pending).toBe('Pending review');
	expect(Object.keys(correctionStatusLabels)).toEqual([
		'pending',
		'approved',
		'rejected',
		'cancelled'
	]);
});
it('summarises field names without exposing proposed identity or identifier values', () => {
	const summary = correctionFieldSummary({
		first_name: 'Amara',
		nin: '12345678901',
		date_of_birth: '1992-03-15'
	});
	expect(summary).toBe('First name, NIN, Date of birth');
	expect(summary).not.toContain('12345678901');
	expect(summary).not.toContain('Amara');
	expect(summary).not.toContain('1992-03-15');
	expect(correctionFieldSummary(null)).toBe('-');
});
it('uses a hyphen for an undecided or unavailable decision date', () => {
	expect(correctionDate(null)).toBe('-');
	expect(correctionDate('invalid')).toBe('-');
});
