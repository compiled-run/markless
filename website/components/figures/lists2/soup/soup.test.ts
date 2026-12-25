import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DINERS, DISHES, describeSwap, landing, ordered, RESET, swap, wrong } from './model.ts';
import { drawing } from './scene.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-key-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./soup-anatomy.tsrx', import.meta.url), 'utf8');

describe('one café table, remembered two ways', () => {
	it('swaps two diners and nobody else', () => {
		expect(swap(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['d', 'b', 'c', 'a']);
		expect(landing(0, 260, 100, 4)).toBe(3);
		expect(landing(2, -30, 100, 4)).toBe(2);
	});

	it('serves the old man soup and the child the sundae', () => {
		expect(DINERS.map((d) => d.name)).toEqual(['Gus', 'Ana', 'Ben', 'Dot']);
		expect(ordered('gus')).toBe('soup');
		expect(ordered('dot')).toBe('sundae');
		expect(DISHES).toEqual(['soup', 'salad', 'burger', 'sundae']);
	});

	it('finds who has the wrong dish and says what each table did', () => {
		const seat = [
			{ id: 'dot', dish: 'soup' },
			{ id: 'ana', dish: 'salad' },
			{ id: 'ben', dish: 'burger' },
			{ id: 'gus', dish: 'sundae' },
		];
		const person = [
			{ id: 'dot', dish: 'sundae' },
			{ id: 'ana', dish: 'salad' },
			{ id: 'ben', dish: 'burger' },
			{ id: 'gus', dish: 'soup' },
		];
		expect(wrong(seat)).toBe('dot gus');
		expect(wrong(person)).toBe('');
		expect(describeSwap('gus', 'dot', person, seat)).toBe(
			'Gus and Dot swap seats. Where the waiter remembers the person, Gus has the soup and Dot has the sundae. Where the waiter remembers the seat, Gus now has the sundae and Dot has the soup.',
		);
		expect(RESET).toBe('Everyone is back in their own seat, and at both tables each diner has what they ordered.');
	});

	it('shows one list with two real @for blocks, and each dish is a row-owned checkbox set by no expression', () => {
		expect(piece).toContain('@for (const diner of table; index i; key i) {');
		expect(piece).toContain('@for (const diner of table; key diner.id) {');
		expect(piece.match(/@for \(/g)).toHaveLength(2);
		expect(piece.match(/<input class="dish" data-dish="\w+" type="checkbox" tabindex="-1" hidden \/>/g)).toHaveLength(8);
		expect(piece).not.toMatch(/checked=\{/);
	});

	it('never reads the index in the rows keyed by the person, so they are moved and not rebuilt', () => {
		const people = piece.slice(piece.indexOf('key diner.id) {'), piece.indexOf('<figcaption'));
		expect(people).not.toMatch(/\bi\b/);
	});

	it('labels each table with the notepad column and the code', () => {
		expect(piece).toContain('<span>Waiter remembers the seat</span>');
		expect(piece).toContain('<code>key i</code>');
		expect(piece).toContain('<span>Waiter remembers the person</span>');
		expect(piece).toContain('<code>key diner.id</code>');
		for (const line of ['seat 1 soup', 'seat 4 sundae', 'Gus soup', 'Dot sundae']) expect(piece).toContain(`<span>${line}</span>`);
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).toContain("event.key !== 'ArrowLeft' && event.key !== 'ArrowRight'");
		expect(piece).not.toMatch(/<h[1-6]|:hover|!important|role="switch"|type="radio"/);
		for (const name of piece.matchAll(/@keyframes ([\w-]+)/g)) expect(name[1]).toMatch(/^soup-/);
	});

	it('draws four different diners and four dishes, the same every time', () => {
		expect(art.diners.map((d) => d.id)).toEqual(DINERS.map((d) => d.id));
		expect(new Set(art.diners.map((d) => d.ink)).size).toBe(4);
		for (const d of art.diners) expect(d.ink.length).toBeGreaterThan(1500);
		for (const dish of DISHES) expect(art.dishes[dish].ink.length).toBeGreaterThan(500);
		expect(art.table.seats).toHaveLength(4);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(110_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import SoupAnatomy from '../components/figures/lists2/soup/soup-anatomy.tsrx';");
		expect(page).toContain('<SoupAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by soup.test.ts from scene.ts. Run the figure tests with -u to refresh.
import type { drawing } from './scene.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./soup.art.ts');
	});
});
