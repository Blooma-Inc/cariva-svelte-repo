import type { ColumnDef } from '@tanstack/table-core';
import {
	renderComponent,
	textSnippet
} from '@cariva/ui/components/ui/data-table/render-helpers.js';
import { Button } from '@cariva/ui/components/ui/button/index.js';
import Status from './encounter-status.svelte';
import { encounterDate } from '$lib/utils/encounter-workspace';
export function encounterColumns(
	open: (uid: string) => void,
	timezone: () => string
): ColumnDef<EncounterItem, unknown>[] {
	return [
		{
			accessorKey: 'encounter_no',
			header: 'Encounter',
			enableSorting: false,
			cell: ({ row }) =>
				renderComponent(Button, {
					variant: 'link',
					children: textSnippet(row.original.encounter_no),
					onclick: () => open(row.original.uid)
				})
		},
		{
			id: 'practitioner',
			header: 'Practitioner',
			enableSorting: false,
			cell: ({ row }) =>
				row.original.primary_practitioner?.display_name ??
				(row.original.primary_practitioner_uid ? 'Practitioner unavailable' : 'Unassigned')
		},
		{
			accessorKey: 'encounter_class',
			header: 'Care setting',
			enableSorting: false,
			cell: ({ row }) =>
				({ outpatient: 'Outpatient', emergency: 'Emergency', inpatient: 'Inpatient' })[
					row.original.encounter_class
				]
		},
		{
			accessorKey: 'status',
			header: 'Status',
			enableSorting: false,
			cell: ({ row }) => renderComponent(Status, { status: row.original.status })
		},
		{
			accessorKey: 'started_at',
			header: 'Started',
			enableSorting: false,
			cell: ({ row }) => encounterDate(row.original.started_at, timezone())
		}
	];
}
