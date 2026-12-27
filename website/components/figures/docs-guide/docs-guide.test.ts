import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { drawing as compare, KNIGHT, PAWNS } from './compare.ts';
import { addressOf, FOLDERS, NAMES } from './explorer.ts';
import { compactArt } from '../ink/compact-path.ts';
import { discoverPageFiles } from '../../../../packages/router/src/vite/route-typegen.ts';

const site = (path: string) => new URL('../../../' + path, import.meta.url);
const toy = readFileSync(new URL('./explorer-figure.tsui', import.meta.url), 'utf8');

describe('improve the docs explorer figure', () => {
	it('names real folders and real concept pages', () => {
		for (const folder of FOLDERS) expect(existsSync(site(folder))).toBe(true);
		for (const name of NAMES) expect(existsSync(site('pages/concepts/' + name + '.mdx'))).toBe(true);
	});

	it('serves a file at its path under pages/, and nothing outside it', async () => {
		const served = await discoverPageFiles(fileURLToPath(site('')));
		for (const name of NAMES) expect(served).toContain('/pages/concepts/' + name + '.mdx');
		expect(served.filter((file) => !file.startsWith('/pages/'))).toEqual([]);
		expect(addressOf('pages/concepts/', 'state')).toBe('/concepts/state');
		expect(addressOf('pages/', 'state')).toBe('/state');
		expect(addressOf('components/', 'state')).toBe('');
	});

	it('teaches the textbook column with a subtitles toggle, not a counter', () => {
		const notes = readFileSync(new URL('./subtitles-notes.tsui', import.meta.url), 'utf8');
		const page = readFileSync(site('pages/contributing/improve-the-docs.mdx'), 'utf8');
		expect(notes).toContain('let subtitles = state(false);');
		expect(notes).toContain('CC');
		expect(page).toContain('subtitles-notes.tsui');
		expect(page).not.toMatch(/tally\.tsui|Typos fixed/);
	});

	it('answers press, drag and keys, speaks each change, and drops animation under reduced motion', () => {
		for (const hook of ['onDrop', 'draggable={true}', 'onClick={() => rename()}', "event.key !== 'Escape'", 'aria-live="polite"', 'prefers-reduced-motion: reduce']) expect(toy).toContain(hook);
	});

	it('freezes the compare sketches, and the knight hops to a free square', async () => {
		const art = compare();
		expect(JSON.stringify(compare())).toBe(JSON.stringify(art));
		expect((PAWNS as readonly (readonly number[])[]).some(([c, r]) => c === KNIGHT.to[0] && r === KNIGHT.to[1])).toBe(false);
		expect(Math.abs(KNIGHT.to[0] - KNIGHT.from[0]) * Math.abs(KNIGHT.to[1] - KNIGHT.from[1])).toBe(2);
		const module = `// Written by docs-guide.test.ts from compare.ts. Refresh with the figure tests and -u.
import type { drawing } from './compare.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(art), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./compare.art.ts');
	});
});
