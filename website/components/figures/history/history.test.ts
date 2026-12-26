import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRAWINGS } from './drawings.ts';
import { PAIRS, step, storyParts, STRIPS } from './history.ts';
import { historySprite } from './sprite.ts';

const page = readFileSync(new URL('../../../pages/contributing/history.mdx', import.meta.url), 'utf8');

describe('history strips', () => {
	it('keeps the stops in order, each with its own drawing and story', () => {
		expect(STRIPS.idea.stops.map((stop) => stop.name)).toEqual(['Angular', 'React', 'Marko', 'Wiz', 'Qwik', 'The Qwik team']);
		expect(STRIPS.made.stops.map((stop) => stop.name)).toEqual(['Solid', 'Svelte', 'Vue', 'Ripple and TSRX', 'yuku']);
		const shown = [...STRIPS.idea.stops, ...STRIPS.made.stops].map((stop) => stop.art);
		const paired = PAIRS.flatMap((pair) => [pair.hard.art, pair.fix.art]);
		expect(new Set([...shown, ...paired]).size).toBe(shown.length + paired.length);
		expect(Object.keys(DRAWINGS).sort()).toEqual([...shown, ...paired].sort());
		for (const stop of [...STRIPS.idea.stops, ...STRIPS.made.stops]) expect(stop.story.length).toBeGreaterThan(40);
	});

	it('cuts a story into text and the code between backticks', () => {
		expect(storyParts('Then `a = 1` and `b()` work.')).toEqual([
			{ text: 'Then ', code: false, at: 0 },
			{ text: 'a = 1', code: true, at: 1 },
			{ text: ' and ', code: false, at: 2 },
			{ text: 'b()', code: true, at: 3 },
			{ text: ' work.', code: false, at: 4 },
		]);
	});

	it('moves one stop per arrow key and stops at either end', () => {
		expect(step(0, 'ArrowLeft', 6)).toBe(0);
		expect(step(0, 'ArrowRight', 6)).toBe(1);
		expect(step(5, 'ArrowRight', 6)).toBe(5);
		expect(step(3, 'ArrowLeft', 6)).toBe(2);
		expect(step(3, 'Enter', 6)).toBe(3);
	});

	it('inks every drawing, and gives every logo a tone', () => {
		for (const drawing of Object.values(DRAWINGS)) {
			expect(drawing.ink.length).toBeGreaterThan(100);
			if (drawing.kind === 'logo') expect(drawing.tone?.length).toBeGreaterThan(40);
		}
	});

	it('places both strips and the pairs on the page', () => {
		expect(page).toContain("<LoreStrip strip=\"idea\" />");
		expect(page).toContain("<LoreStrip strip=\"made\" />");
		expect(page).toContain('<Struggles />');
	});
});

describe('frozen sprite', () => {
	it('writes every drawing into one sprite file (run with -u after editing)', async () => {
		await expect(historySprite()).toMatchFileSnapshot('./history.ink.svg');
	});
});
