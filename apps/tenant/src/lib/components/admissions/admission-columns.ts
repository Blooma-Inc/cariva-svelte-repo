import type { ColumnDef } from '@tanstack/table-core';
import { renderComponent } from '@cariva/ui/components/ui/data-table/render-helpers.js';
import { admissionAttending, dischargeOutcome } from '$lib/utils/admissions';
import { encounterDate } from '$lib/utils/encounter-workspace';
import AdmissionActions from './admission-actions.svelte';
import AdmissionBed from './admission-bed.svelte';
import AdmissionPatient from './admission-patient.svelte';

export function admissionColumns(
	timezone: string,
	ended: boolean,
	onOpen?: (item: AdmissionItem) => void
): ColumnDef<AdmissionItem, unknown>[] {
	const columns: ColumnDef<AdmissionItem, unknown>[] = [
		{
			id: 'patient',
			header: 'Patient',
			cell: ({ row }) => renderComponent(AdmissionPatient, { item: row.original })
		},
		{
			id: 'bed',
			header: 'Ward and bed',
			cell: ({ row }) => renderComponent(AdmissionBed, { item: row.original })
		},
		{
			id: 'attending',
			header: 'Attending doctor',
			cell: ({ row }) => admissionAttending(row.original)
		},
		{
			id: 'admitted',
			header: 'Admitted',
			cell: ({ row }) => encounterDate(row.original.admitted_at, timezone)
		},
		...(ended
			? [
					{
						id: 'discharged',
						header: 'Discharged',
						cell: ({ row }) =>
							row.original.discharged_at
								? `${encounterDate(row.original.discharged_at, timezone)} · ${dischargeOutcome(row.original.discharge_disposition)}`
								: 'Not discharged'
					} satisfies ColumnDef<AdmissionItem, unknown>
				]
			: []),
		{
			id: 'actions',
			header: 'Actions',
			meta: { className: 'text-right' },
			cell: ({ row }) => renderComponent(AdmissionActions, { item: row.original, timezone, onOpen })
		}
	];
	return columns.map((column) => ({ ...column, enableSorting: false }));
}
