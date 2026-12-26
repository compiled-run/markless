import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampSky, describeSky, describeSprinkler, dragged, shownSky } from './model.ts';
import { drawing } from './fence.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_styling-inside-1.mdx', import.meta.url), 'utf8');
const yard = readFileSync(new URL('./fence-anatomy.tsui', import.meta.url), 'utf8');
const nextDoor = readFileSync(new URL('./next-door.tsui', import.meta.url), 'utf8');

describe('a fence your sprinkler stops at and the sunset crosses', () => {
	it('moves the sun along its path and keeps --sky between 0 and 1', () => {
		expect(dragged(0, 0, 0)).toBe(0);
		expect(dragged(0, 72, 58)).toBe(1);
		expect(dragged(0.5, -500, -500)).toBe(0);
		expect(dragged(0, 36, 29)).toBe(0.5);
		expect(clampSky(1.3)).toBe(1);
		expect(shownSky(0.3)).toBe('0.30');
	});

	it('says what each change did', () => {
		expect(describeSprinkler(true)).toBe('The sprinkler is on. Your lawn is wet up to the fence, and the lawn next door stays dry.');
		expect(describeSprinkler(false)).toBe('The sprinkler is off. Your lawn dries out.');
		expect(describeSky(0)).toBe('The sun is high. Both lawns are their daytime green.');
		expect(describeSky(1)).toBe('The sun is low. Both lawns turn orange, the one next door too.');
	});

	it('is two real files: the yard sets --sky around the neighbour and wets only its own .lawn', () => {
		expect(yard).toContain("import NextDoor from './next-door.tsui';");
		expect(yard).toContain("style={'--sky:' + sky}");
		expect(yard).toContain(".fence[data-sprinkler='on'] .lawn {");
		expect(nextDoor).toContain('.lawn {');
		expect(nextDoor).toContain('var(--sky, 0)');
		expect(nextDoor).not.toContain('sprinkler');
		expect(nextDoor).not.toContain('@markless/core');
		expect(yard).toContain('yard.tsui</text>');
		expect(nextDoor).toContain('next-door.tsui</text>');
	});

	it('is accessible and still until the reader acts', () => {
		expect(yard).toContain('aria-live="polite"');
		expect(yard).toContain('role="slider"');
		expect(yard).toContain('aria-pressed=');
		expect(yard).toContain('prefers-reduced-motion: no-preference');
		for (const file of [yard, nextDoor]) {
			expect(file).not.toMatch(/<h[1-6]/);
			expect(file).not.toMatch(/:hover/);
			expect(file).not.toMatch(/!important/);
			for (const name of file.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes fence-/);
		}
	});

	it('draws the same every time and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.fence.ink.length).toBeGreaterThan(2000);
		expect(JSON.stringify(art).length).toBeLessThan(95_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import FenceAnatomy from '../components/figures/styling/fence/fence-anatomy.tsui';");
		expect(page).toContain('<FenceAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by fence.test.ts from fence.ts. Run the figure tests with -u to refresh.
import type { drawing } from './fence.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./fence.art.ts');
	});
});
