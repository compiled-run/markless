import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeSwap, landing, NAMED, NUMBER, RESET, SUSPECTS, swap } from './model.ts';
import { drawing } from './scene.ts';
import { compactArt } from '../../ink/compact-path.ts';
import { spriteArt } from '../../ink/sprite.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-key-1.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./number-three-anatomy.tsui', import.meta.url), 'utf8');

describe('one lineup, two slips', () => {
	it('swaps two men and nobody else', () => {
		expect(swap(['a', 'b', 'c', 'd', 'e'], 1, 3)).toEqual(['a', 'd', 'c', 'b', 'e']);
		expect(swap(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
		expect(landing(1, 130, 100, 5)).toBe(2);
		expect(landing(1, -400, 100, 5)).toBe(0);
		expect(landing(3, 20, 100, 5)).toBe(3);
	});

	it('starts with Mr Moss on spot 3, so both slips mean the same man', () => {
		expect(SUSPECTS[NUMBER]?.id).toBe(NAMED);
		expect(SUSPECTS[NUMBER]?.name).toBe('Moss');
	});

	it('says whom each slip points at after a swap', () => {
		expect(describeSwap('moustache', 'bowler', 'moustache', 4, 'bowler')).toBe(
			'Mr Moss and Mr Quill swap places. The slip that says Mr Moss points at Mr Moss on spot 5. The slip that says number 3 points at Mr Quill, who stands there now.',
		);
		expect(describeSwap('hat', 'stripes', 'moustache', 2, 'moustache')).toBe(
			'Mr Pike and Mr Fry swap places. The slip that says Mr Moss points at Mr Moss on spot 3. The slip that says number 3 points at him too.',
		);
		expect(RESET).toBe('Everyone is back in place. Both slips point at Mr Moss on spot 3.');
	});

	it('shows one list with two real @for blocks, and each slip arrow is a row-owned checkbox set by no expression', () => {
		expect(piece).toContain('@for (const suspect of line; key suspect.id) {');
		expect(piece).toContain('@for (const suspect of line; index i; key i) {');
		expect(piece.match(/@for \(/g)).toHaveLength(2);
		expect(piece.match(/<input class="mark" type="checkbox" tabindex="-1" hidden \/>/g)).toHaveLength(2);
		expect(piece).not.toMatch(/checked=\{/);
	});

	it('never reads the index in the rows keyed by who he is, so they are moved and not rebuilt', () => {
		const people = piece.slice(piece.indexOf('key suspect.id) {'), piece.indexOf('<div class="slips">'));
		expect(people).not.toMatch(/\bi\b/);
	});

	it('labels the slips with the witness words and the code', () => {
		expect(piece).toContain('<p>It was number 3.</p>');
		expect(piece).toContain('<code>key i</code>');
		expect(piece).toContain('<p>It was Mr Moss.</p>');
		expect(piece).toContain('<code>key suspect.id</code>');
		for (const n of [1, 2, 3, 4, 5]) expect(piece).toContain(`>${n}</text>`);
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).toContain("event.key !== 'ArrowLeft' && event.key !== 'ArrowRight'");
		expect(piece).not.toMatch(/<h[1-6]|:hover|!important|role="switch"|type="radio"/);
	});

	it('draws five different men with name cards and one arrow per spot per slip, the same every time', () => {
		expect(art.suspects.map((s) => s.id)).toEqual(SUSPECTS.map((s) => s.id));
		expect(new Set(art.suspects.map((s) => s.ink)).size).toBe(5);
		for (const s of art.suspects) {
			expect(s.ink.length).toBeGreaterThan(1500);
			expect(s.held.ink.length).toBeGreaterThan(200);
			expect(s.alarm.ink.length).toBeGreaterThan(200);
		}
		expect(art.arrows.number).toHaveLength(5);
		expect(new Set(art.arrows.name).size).toBe(5);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(90_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import NumberThreeAnatomy from '../components/figures/lists2/number-three/number-three-anatomy.tsui';");
		expect(page).toContain('<NumberThreeAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		// The arrows stay path data: one is drawn in along its length.
		const sprite = spriteArt(compactArt(art), new Set(['number', 'name']));
		const module = `// Written by number-three.test.ts from scene.ts. Run the figure tests with -u to refresh.
import type { drawing } from './scene.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(sprite.art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./number-three.art.ts');
		await expect(sprite.svg).toMatchFileSnapshot('./number-three.ink.svg');
	});
});
