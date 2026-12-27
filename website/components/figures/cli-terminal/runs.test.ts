import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMMAND, FLAGS } from '../cli/session.ts';
import { ORDER, RUNS } from './runs.ts';

const page = readFileSync(new URL('../../../pages/reference/cli.mdx', import.meta.url), 'utf8');
const art = (name: string) => new URL(`../../../public/examples/ink/${name}`, import.meta.url);

describe('cli terminal figure', () => {
	it('types the same command each way, and only the flags run carries the --', () => {
		for (const run of ORDER) expect(RUNS[run].lines[0]!.text.startsWith(COMMAND)).toBe(true);
		expect(RUNS.flags.lines[1]!.text.trim()).toBe('-- ' + FLAGS);
		expect(RUNS.nodash.lines[1]!.text.trim()).toBe(FLAGS);
	});

	it('is on the page, beside the command it runs', () => {
		expect(page).toContain('<CliTerminal />');
		expect(page).toContain(COMMAND + ' -- ' + FLAGS);
	});

	it('has its painted scene and keys in both themes', () => {
		for (const name of ['wide', 'narrow', 'key-wide', 'key-wide-lit', 'key-narrow', 'key-narrow-lit'])
			for (const theme of ['light', 'dark']) expect(existsSync(art(`cli-terminal-${name}.${theme}.svg`))).toBe(true);
	});
});
