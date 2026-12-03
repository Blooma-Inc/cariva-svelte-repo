import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { compile } from 'svelte/compiler';
import { expect, it } from 'vitest';

it.each([
	'vitals-form-modal',
	'vitals-form',
	'vitals-list',
	'vitals-reading-card',
	'patient-vitals'
])('generates valid browser JavaScript for %s', (name) => {
	const filename = `src/lib/components/vitals/${name}.svelte`;
	const output = compile(readFileSync(filename, 'utf8'), { filename, generate: 'client' });
	expect(() =>
		execFileSync(process.execPath, ['--check', '--input-type=module'], { input: output.js.code })
	).not.toThrow();
});
