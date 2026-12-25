import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHANGE_MS, CUE, describeScene, FIRST_SCENE, nameOf, pieceOf, PIECES, RAISED, ROPE } from './model.ts';
import { drawing } from './curtain.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-first-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./curtain-anatomy.tsrx', import.meta.url), 'utf8');

describe('a first scene set behind the curtain, and every later one changed on stage', () => {
	it('opens on scene 1 already set and goes round the set pieces in order', () => {
		expect(FIRST_SCENE).toBe(1);
		expect(CHANGE_MS).toBe(1500);
		expect([1, 2, 3, 4, 5].map(pieceOf)).toEqual([0, 1, 2, 3, 0]);
		expect(nameOf(5)).toBe(PIECES[0]);
		expect(art.sets).toHaveLength(PIECES.length);
	});

	it('says what each cue and each pull of the rope did', () => {
		expect(CUE).toBe('Go. A stagehand wheels the next set piece on, in front of you. Wait for it.');
		expect(describeScene(2)).toBe('Scene 2 is set: a street lamp. It was changed on stage while you watched and waited.');
		expect(ROPE).toContain('behind it the stagehand sets the stage for scene 1');
		expect(RAISED).toBe('The curtain is up, and scene 1 is already set: a tree. Nobody waited for it.');
	});

	it('paces the wait with animations, never a timer, and has one stagehand', () => {
		expect(piece).toContain('onAnimationEnd={changed}');
		expect(piece).toContain('onAnimationEnd={raised}');
		expect(piece).not.toMatch(/setTimeout|setInterval/);
		expect(piece.match(/class="stagehand"/g)).toHaveLength(1);
	});

	it('uses no word but the scene number and GO in the drawing', () => {
		expect(piece.match(/<text/g)).toHaveLength(2);
		expect(piece).toContain('>GO</text>');
		expect(piece).not.toMatch(/server|browser|hydrat/i);
	});

	it('is accessible and still until pressed', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		expect(piece).toMatch(/event\.key !== 'Escape'\) return;/);
	});

	it('draws the same scene every time, and stays small', () => {
		for (const set of art.sets) expect(set.ink.length).toBeGreaterThan(1500);
		expect(art.stagehand.ink.length).toBeGreaterThan(3000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(250_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import CurtainAnatomy from '../components/figures/async2/curtain/curtain-anatomy.tsrx';");
		expect(page).toContain('<CurtainAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by curtain.test.ts from curtain.ts. Run the figure tests with -u to refresh.
import type { drawing } from './curtain.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./curtain.art.ts');
	});
});
