import { now } from '@internationalized/date';
import { clockTime } from './doses';

export const doseStates: Record<string, string> = {
	overdue: 'Overdue',
	due: 'Due now',
	upcoming: 'Upcoming',
	recorded: 'Recorded'
};
export const roundPeriods = { earlier: -8, now: -2, later: 4 };
export type RoundPeriod = keyof typeof roundPeriods;

export function roundWindow(period: RoundPeriod, timezone: string) {
	const from = now(timezone)
		.set({ minute: 0, second: 0, millisecond: 0 })
		.add({ hours: roundPeriods[period] });
	return { from: from.toAbsoluteString(), to: from.add({ hours: 6 }).toAbsoluteString() };
}
export function periodLabel(period: RoundPeriod, timezone: string) {
	const { from, to } = roundWindow(period, timezone);
	return `${clockTime(from, timezone)} to ${clockTime(to, timezone)}`;
}

export const doseKey = (item: DoseItem) => `${item.prescription_uid}:${item.scheduled_for}`;
export async function loadAllDoses(
	page: (offset: number) => Promise<{ items: DoseItem[]; total: number }>
) {
	for (let attempt = 0; attempt < 3; attempt++) {
		const found = new Map<string, DoseItem>();
		const totals = new Set<number>();
		let offset = 0,
			more = true;
		while (more) {
			const { items, total } = await page(offset);
			for (const item of items) found.set(doseKey(item), item);
			totals.add(total);
			offset += items.length;
			more = items.length > 0 && offset < total;
		}
		if (totals.size === 1 && totals.has(found.size)) return [...found.values()];
	}
	throw new Error('The doses changed while they were loading. Try again.');
}

const compare = (a = '', b = '') => a.localeCompare(b, 'en', { numeric: true });
export function byBed(a: DoseItem, b: DoseItem) {
	return (
		Number(!a.current_bed) - Number(!b.current_bed) ||
		compare(a.current_bed?.ward_name, b.current_bed?.ward_name) ||
		compare(a.current_bed?.bed_label, b.current_bed?.bed_label) ||
		compare(a.patient.display_name, b.patient.display_name)
	);
}
export function groupByStay(items: DoseItem[]) {
	const stays = new Map<string, DoseItem[]>();
	for (const item of items)
		stays.set(item.admission_uid, [...(stays.get(item.admission_uid) ?? []), item]);
	return [...stays.values()].sort(([a], [b]) => byBed(a, b));
}
export function bedLabel(item: DoseItem, withWard: boolean) {
	if (!item.current_bed) return 'No bed yet';
	const { ward_name, bed_label } = item.current_bed;
	return withWard ? `${ward_name} · ${bed_label}` : bed_label;
}
