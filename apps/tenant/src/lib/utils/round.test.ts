import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dose } from '$lib/components/doses/tests/fixtures';
import { bedLabel, groupByStay, loadAllDoses, periodLabel, roundWindow } from './round';

const zone = 'Africa/Lagos';
const bed = (label: string, ward = 'Male ward') =>
	({ bed_label: label, ward_name: ward }) as DoseItem['current_bed'];
const many = (count: number) =>
	Array.from({ length: count }, (_, n) => dose({ prescription_uid: `order-${n}` }));

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-28T13:02:00Z');
});
afterEach(() => vi.useRealTimers());

it('shows two hours back and four hours ahead in the branch timezone', () => {
	expect(periodLabel('now', zone)).toBe('12:00 to 18:00');
	expect(periodLabel('earlier', zone)).toBe('06:00 to 12:00');
	expect(periodLabel('later', zone)).toBe('18:00 to 00:00');
	expect(roundWindow('now', zone)).toEqual({
		from: '2026-12-28T11:00:00.000Z',
		to: '2026-12-28T17:00:00.000Z'
	});
});
it('loads every page of doses', async () => {
	const all = many(230);
	const page = vi.fn(async (offset: number) => ({
		items: all.slice(offset, offset + 100),
		total: all.length
	}));
	expect(await loadAllDoses(page)).toHaveLength(230);
	expect(page.mock.calls.map(([offset]) => offset)).toEqual([0, 100, 200]);
});
it('starts again when the list moved between pages, so no dose is skipped', async () => {
	const all = many(150);
	let first = true;
	const page = async (offset: number) => {
		const list = first && offset ? [...all.slice(1), all[0]] : all;
		if (offset) first = false;
		return { items: list.slice(offset, offset + 100), total: 150 };
	};
	const found = await loadAllDoses(page);
	expect(new Set(found.map((item) => item.prescription_uid)).size).toBe(150);
});
it('fails rather than show a list with doses missing', async () => {
	const page = async (offset: number) => ({ items: offset ? [] : many(100), total: 101 });
	await expect(loadAllDoses(page)).rejects.toThrow('changed while they were loading');
});
it('starts again when the number of doses changes while loading', async () => {
	let calls = 0;
	const page = async (offset: number) => {
		calls++;
		return { items: many(150).slice(offset, offset + 100), total: calls === 1 ? 151 : 150 };
	};
	expect(await loadAllDoses(page)).toHaveLength(150);
	expect(calls).toBe(4);
});
it('groups doses by patient in ward and bed order, and keeps the server order inside', () => {
	const stays = groupByStay([
		dose({ admission_uid: 'c', current_bed: null }),
		dose({ admission_uid: 'b', current_bed: bed('Bed 10'), state: 'overdue' }),
		dose({ admission_uid: 'a', current_bed: bed('Bed 2') }),
		dose({ admission_uid: 'd', current_bed: bed('Bed 1', 'Female ward') }),
		dose({ admission_uid: 'b', current_bed: bed('Bed 10'), state: 'due' })
	]);
	expect(stays.map(([first]) => first.admission_uid)).toEqual(['d', 'a', 'b', 'c']);
	expect(stays[2].map((item) => item.state)).toEqual(['overdue', 'due']);
	expect(bedLabel(stays[0][0], true)).toBe('Female ward · Bed 1');
	expect(bedLabel(stays[3][0], true)).toBe('No bed yet');
});
