import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawing } from './marks.ts';
import { CLEARED, describeBlocks, describePart, LINES, nextGuest, NOTES, PARTS, SOURCE, stepPart, VALUES } from './model.ts';
import type { Token } from './printout.ts';
import { compactArt } from '../ink/compact-path.ts';

// The site's fence renderer runs in a child process: shiki's wasm engine loads under Node but not under the test runner.
const fences = JSON.parse(execFileSync(process.execPath, [new URL('./fence-colours.ts', import.meta.url).pathname], { encoding: 'utf8' })) as { figure: Token[][]; page: Token[][][] };
const tokens = fences.figure;
const page = readFileSync(new URL('../../../pages/start/reading-tsui.mdx', import.meta.url), 'utf8');
const printout = readFileSync(new URL('./printout-anatomy.tsui', import.meta.url), 'utf8');
const art = drawing(tokens);

/** Each character of a line with the light and dark colour it is painted in. */
const painted = (runs: readonly Token[]) => runs.flatMap((run) => [...run.content].map((char) => ({ char, color: run.color, dark: run.dark })));

describe('the printed file and its parts', () => {
	it('prints a short file with every kind of { } plus @for and @if', () => {
		expect(LINES.length).toBeLessThanOrEqual(15);
		expect(SOURCE).toContain('@for (');
		expect(SOURCE).toContain('@if (');
		expect(VALUES.map((value) => value.text)).toEqual(["{name === 'Ada' ? 'host' : ''}", '{name}', '{clear}']);
		for (const part of PARTS) expect(LINES[part.line]!.text).toContain(part.text);
	});

	it('lists the parts top to bottom: two instructions, the element, the @ blocks and the values', () => {
		expect(PARTS.map((part) => part.line)).toEqual(PARTS.map((part) => part.line).sort((a, b) => a - b));
		expect(PARTS.filter((part) => part.kind === 'instruction').map((part) => part.key)).toEqual(['guests', 'clear']);
		expect(PARTS.find((part) => part.kind === 'element')).toMatchObject({ line: 3, to: 13 });
		expect(LINES[13]!.text).toBe('</section>');
	});

	it('gives every part a note of at most four words, full and empty', () => {
		for (const part of PARTS) for (const note of Object.values(NOTES[part.key]!)) expect(note.split(' ').length).toBeLessThanOrEqual(4);
		expect(NOTES.guests!.full).toBe('runs, shows nothing');
		expect(NOTES.section!.full).toBe('goes on the page');
	});

	it('says one plain sentence per selection, and nothing with none', () => {
		expect(describePart('', 'full')).toBe('');
		for (const part of PARTS) for (const guests of ['full', 'empty'] as const) expect(describePart(part.key, guests).endsWith('.')).toBe(true);
		expect(describePart('guests', 'full')).toContain('puts nothing on the page');
		expect(describePart('if', 'empty')).toContain('No one yet is showing');
		expect(CLEARED).toContain('No one yet');
	});

	it('walks with arrow keys and wraps at both ends', () => {
		expect(stepPart('', 1)).toBe('guests');
		expect(stepPart('', -1)).toBe('onclick');
		expect(stepPart('onclick', 1)).toBe('guests');
		expect(stepPart('guests', -1)).toBe('onclick');
		expect(stepPart('section', 1)).toBe('for');
	});
});

describe('the figure', () => {
	it('keeps the code level on the torn paper', () => {
		const [first, second] = art.lines;
		const step = second!.y - first!.y;
		expect(step).toBeGreaterThan(art.fontSize);
		expect(first!.y - art.fontSize).toBeGreaterThan(art.fontSize * 2);
		expect(art.view.height - art.lines.at(-1)!.y).toBeGreaterThan(art.fontSize * 2);
		for (const line of art.lines) {
			expect(line.y).toBeCloseTo(first!.y + line.key * step);
			expect(line.y).toBeLessThan(art.view.height);
			for (const run of line.pieces) expect(run.x + run.text.length * art.fontSize * 0.6).toBeLessThan(art.view.width);
		}
	});

	it('gives every part one mark: a swipe on a value, a bracket on anything else', () => {
		expect(art.parts.map((part) => part.key)).toEqual(PARTS.map((part) => part.key));
		for (const part of art.parts) {
			expect(part.swipe).toBe(part.kind === 'value');
			expect(part.mark.d.length).toBeGreaterThan(20);
			expect(part.hit).toMatch(/^left:[\d.]+%;top:[\d.]+%;width:[\d.]+%;height:[\d.]+%$/);
		}
	});

	it('lights only the code a value covers, keyed by its part', () => {
		const lit = art.lines.flatMap((line) => line.pieces).filter((piece) => piece.lit);
		expect([...new Set(lit.map((piece) => piece.lit))]).toEqual(['class', 'name', 'onclick']);
		expect(lit.map((piece) => piece.text).join('').replace(/ /g, '')).toBe(VALUES.map((value) => value.text).join('').replace(/ /g, ''));
	});

	it('draws a page whose every spot is lit by named parts, with one note per part and list state', () => {
		const words = art.page.texts.map((text) => text.text);
		expect(words).toContain('guests.example');
		expect(art.page.shapes.filter(s => s.cls === 'address')).toHaveLength(1);
		expect(art.page.shapes.some(s => s.cls === 'ink refresh')).toBe(false);
		expect(art.page.reload).toBe('left:81.304%;top:3.333%;width:13.913%;height:12.593%');
		expect(words).toEqual(expect.arrayContaining(['Ada', 'Grace', 'No one yet', 'Clear']));
		expect(art.page.notes).toHaveLength(PARTS.length * 2);
		for (const part of PARTS) expect(art.page.shapes.some((shape) => shape.cls.split(' ').includes('on-' + part.key)) || ['guests', 'clear'].includes(part.key)).toBe(true);
		expect(art.page.shapes.some((shape) => shape.cls.includes('on-guests') || shape.cls.includes('on-clear'))).toBe(false);
		expect(art.page.texts.find((text) => text.text === 'Ada')!.cls).toContain('host');
	});

	it('changes only when the reader acts, clears on Escape and speaks each change', () => {
		expect(printout).not.toContain('setInterval');
		expect(printout).toContain("event.key !== 'Escape'");
		expect(printout).toContain('aria-live="polite"');
		expect(printout).toContain('<figcaption class="sr">');
	});
});

describe('the printout is coloured exactly like the page’s code blocks', () => {
	it('reads the same text the fence renderer prints', () => {
		expect(tokens.map((line) => line.map((token) => token.content).join(''))).toEqual(SOURCE.split('\n'));
	});

	it('paints every line the page also shows in a code block in that block’s colours, light and dark', () => {
		const shared = new Map<string, ReturnType<typeof painted>>();
		for (const block of fences.page) for (const line of block) shared.set(line.map((run) => run.content).join('').trim(), painted(line).filter((_, i, all) => i >= all.findIndex((c) => c.char.trim())));
		// A lone closing brace takes the colour of the block it closes, so only lines with more than one character are compared.
		const checked = tokens.filter((line) => line.map((run) => run.content).join('').trim().length > 1 && shared.has(line.map((run) => run.content).join('').trim()));
		expect(checked.map((line) => line.map((run) => run.content).join('').trim())).toEqual(expect.arrayContaining(['export default function GuestList() @{', "let guests = state(['Ada', 'Grace']);"]));
		for (const line of checked) {
			const ours = painted(line).filter((_, i, all) => i >= all.findIndex((c) => c.char.trim()));
			expect(ours).toEqual(shared.get(line.map((run) => run.content).join('').trim()));
		}
	});

	it('draws each token in the colour the renderer gave it, with no mixing', () => {
		const tinted = art.lines.flatMap((line) => line.pieces).filter((piece) => piece.tint);
		const pairs = new Set(tokens.flat().filter((token) => token.color).map((token) => `--c:${token.color};--cd:${token.dark || 'var(--ink)'}`));
		expect(tinted.length).toBeGreaterThan(10);
		for (const piece of tinted) expect(pairs).toContain(piece.tint);
		expect(printout).toMatch(/\.tint \{\s*fill: var\(--c\);/);
	});
});

describe('the @ blocks demo', () => {
	it('adds the next guest not already going and says what the @for and @if show', () => {
		expect(nextGuest(['Ada', 'Grace'])).toBe('Linus');
		expect(nextGuest([])).toBe('Ada');
		expect(describeBlocks(0)).toBe('No guests. The @for draws no rows, and the @if line, No one yet, is shown.');
		expect(describeBlocks(1)).toBe('1 guest. The @for draws one row, and the @if line is hidden.');
		expect(describeBlocks(3)).toBe('3 guests. The @for draws 3 rows, and the @if line is hidden.');
	});
});

describe('the page', () => {
	it('opens with the one printout figure and no other reading figure', () => {
		expect(page.indexOf('<PrintoutAnatomy />')).toBeGreaterThan(page.indexOf('## Point at a line'));
		expect(page.match(/<PrintoutAnatomy \/>/g)).toHaveLength(1);
		expect(page).not.toContain('SketchAnatomy');
	});

	it('ends on the @ blocks section as three links onward, with no demo and no table', () => {
		expect(page).not.toContain('BlocksDemo');
		for (const href of ['/concepts/conditionals', '/concepts/lists', '/concepts/async']) expect(page.slice(page.indexOf('## Blocks that start with @'))).toContain(href);
		expect(page).not.toContain('| Block |');
		expect(page).not.toContain('## Where to go next');
		expect(page).not.toMatch(/\bslots?\b/i);
	});
});

describe('frozen art', () => {
	it('draws the same scene every time', () => {
		expect(JSON.stringify(drawing(tokens))).toBe(JSON.stringify(art));
	});

	it('freezes printout.art.ts, a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by reading.test.ts from marks.ts. Run \`vp test -u\` to refresh.
import type { drawing } from './marks.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(art), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./printout.art.ts');
	});
});
