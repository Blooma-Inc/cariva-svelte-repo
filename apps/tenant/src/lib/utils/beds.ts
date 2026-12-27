export const bedStates = {
	available: { label: 'Available', color: 'bg-green-500' },
	occupied: { label: 'Occupied', color: 'bg-red-500' },
	cleaning: { label: 'Cleaning', color: 'bg-sky-500' },
	maintenance: { label: 'Maintenance', color: 'bg-amber-500' },
	inactive: { label: 'Inactive', color: 'bg-gray-400' },
	unavailable: { label: 'Unavailable', color: 'bg-gray-400' }
};
export type BedState = keyof typeof bedStates;

export function bedState(bed: BedItem, wardActive: boolean): BedState {
	if (bed.is_occupied) return 'occupied';
	if (!wardActive || !bed.is_active) return 'inactive';
	if (bed.status === 'cleaning') return 'cleaning';
	if (bed.status === 'maintenance') return 'maintenance';
	return bed.is_available ? 'available' : 'unavailable';
}

export function bedName(label: string) {
	return /^[a-z]?-?\d+[a-z]?$/i.test(label.trim()) ? `Bed ${label.trim()}` : label;
}

export function sortBeds(beds: BedItem[]) {
	return [...new Map(beds.map((bed) => [bed.uid, bed])).values()].sort((a, b) =>
		a.label.localeCompare(b.label, undefined, { numeric: true })
	);
}

export const wardPatients: Record<WardGenderPolicy, string> = {
	mixed: 'Mixed',
	male: 'Male patients',
	female: 'Female patients'
};

export function wardRule(ward: Pick<WardItem, 'name' | 'gender_policy'> | undefined) {
	return ward && ward.gender_policy !== 'mixed'
		? `${ward.name} is for ${wardPatients[ward.gender_policy].toLowerCase()}`
		: 'This ward has a gender rule';
}
