import { compile } from 'svelte/compiler';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

it.each([
	'investigations/order-modal',
	'investigations/care-modal',
	'investigations/care-action-form',
	'investigations/report-details',
	'../../routes/(protected)/laboratory/+page',
	'investigations/collection',
	'../../routes/(protected)/investigations/+page',
	'../../routes/(protected)/patients/[id]/components/patient-record',
	'../../routes/(protected)/patients/[id]/+page',
	'investigations/orders-list',
	'encounters/encounter-details-modal'
])('compiles %s without warnings to runnable JavaScript', (name) => {
	const filename = `src/lib/components/${name}.svelte`;
	const result = compile(readFileSync(filename, 'utf8'), {
		filename,
		generate: 'client',
		runes: true
	});
	expect(result.warnings).toEqual([]);
	expect(() =>
		execFileSync(process.execPath, ['--check', '--input-type=module'], {
			input: result.js.code
		})
	).not.toThrow();
});
