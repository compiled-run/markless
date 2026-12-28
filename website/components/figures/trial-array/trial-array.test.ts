import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describe as say, GAP, itemClass, itemStyle, press, QUEUE, readout, refusal, SHELF, slotClass, slotText, startOf, TILES, TRACKS, TRAIN } from './model.ts';
import { drawing } from './trial-array.ts';
import { compactArt } from '../ink/compact-path.ts';
import { spriteArt } from '../ink/sprite.ts';

const art = drawing();
const at = (n: number) => 1000 + n * (GAP + 1);

describe('each button runs the array method it is named after', () => {
	it('push, shift, reverse and sort move the queue as the methods would', () => {
		let view = startOf(QUEUE);
		view = press(QUEUE, view, 'push', at(1));
		expect(view.items).toEqual(['Melon', 'Ram', 'Frodough', 'Linus', 'Grandalf']);
		expect(say(QUEUE, view)).toBe('push added Grandalf at the end. The line has 5 people.');
		view = press(QUEUE, view, 'shift', at(2));
		expect(view.items).toEqual(['Ram', 'Frodough', 'Linus', 'Grandalf']);
		expect(view.gone).toBe('Melon');
		view = press(QUEUE, view, 'reverse', at(3));
		expect(view.items).toEqual(['Grandalf', 'Linus', 'Frodough', 'Ram']);
		view = press(QUEUE, view, 'sort', at(4));
		expect(view.items).toEqual(['Frodough', 'Grandalf', 'Linus', 'Ram']);
		expect(say(QUEUE, view)).toBe('sort put them in order: Frodough, Grandalf, Linus, Ram.');
	});

	it('pop and splice(1, 1) take from the end and from index 1', () => {
		let view = startOf(TRAIN);
		view = press(TRAIN, view, 'splice', at(1));
		expect(view.items).toEqual(['milk', 'mail', 'logs']);
		expect(view.gone).toBe('coal');
		view = press(TRAIN, view, 'pop', at(2));
		expect(view.items).toEqual(['milk', 'mail']);
		expect(say(TRAIN, view)).toBe('pop took logs off the end. The train has 2 carriages.');
	});

	it('sorts tiles by letter, though two tiles share one', () => {
		let view = press(TILES, startOf(TILES), 'push', at(1));
		expect(view.items.map((id) => TILES.label[id]).join('')).toBe('STOPS');
		view = press(TILES, view, 'reverse', at(2));
		expect(view.items.map((id) => TILES.label[id]).join('')).toBe('SPOTS');
		view = press(TILES, view, 'sort', at(3));
		expect(view.items.map((id) => TILES.label[id]).join('')).toBe('OPSST');
	});

	it('ignores a press while the last one is still moving, so ten fast presses make one change', () => {
		let view = startOf(SHELF);
		const first = press(SHELF, view, 'push', 5000);
		view = first;
		for (let i = 1; i < 10; i++) view = press(SHELF, view, 'push', 5000 + i * 20);
		expect(view).toBe(first);
		expect(view.items).toHaveLength(5);
	});

	it('refuses push when full and pop or shift when empty, in a plain sentence', () => {
		let view = startOf(QUEUE);
		view = press(QUEUE, view, 'push', at(1));
		expect(view.items).toHaveLength(5);
		expect(press(QUEUE, view, 'push', at(9))).toBe(view);
		expect(refusal(QUEUE, view, 'push')).toBe('The line is full, so push has no room. Press Escape to start again.');
		const empty = { ...startOf(TRAIN), items: [] };
		expect(refusal(TRAIN, empty, 'pop')).toBe('The train is empty, so pop has nothing to take.');
	});

	it('places arriving, staying and leaving items', () => {
		const view = press(QUEUE, startOf(QUEUE), 'shift', at(1));
		expect(itemClass(view, 'Melon')).toBe('item leave leave-odd');
		expect(itemClass(view, 'Ram')).toBe('item in in-odd');
		expect(itemClass(view, 'Mark')).toBe('item out out-odd');
		expect(itemStyle(view, 'Ram', art.queue.track)).toBe('--x: 200; --wx: 286; --hop: 0');
		expect(itemStyle(view, 'Melon', art.queue.track)).toBe('--x: 49; --wx: 200; --hop: 0');
	});

	it('re-inks only the tracklist lines whose song changed, and strikes the popped one', () => {
		let view = press(TRACKS, startOf(TRACKS), 'reverse', at(1));
		expect([0, 1, 2].map((i) => slotClass(view, i))).toEqual(['slot on reink reink-odd', 'slot on', 'slot on reink reink-odd']);
		view = press(TRACKS, view, 'pop', at(2));
		expect(slotClass(view, 2)).toBe('slot struck struck-even');
		expect(slotText(TRACKS, view, 2)).toBe('So What');
		expect(readout(TRACKS, view.items)).toBe("songs = ['Blue in Green', 'Freddie']");
	});
});

describe('the drawings', () => {
	it('give every slot a place and every item a drawing, the same every time', () => {
		expect(art.queue.track.slots).toHaveLength(QUEUE.cap);
		expect(art.queue.people).toHaveLength(QUEUE.pool.length);
		expect(art.train.cargo).toHaveLength(TRAIN.pool.length);
		expect(art.shelf.books).toHaveLength(SHELF.pool.length);
		expect(art.tiles.pieces).toHaveLength(TILES.pool.length);
		expect(art.tracklist.rows).toHaveLength(TRACKS.cap);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('keep every slot inside the drawing', () => {
		expect(art.queue.track.slots.at(-1)! + art.queue.bust / 2).toBeLessThanOrEqual(art.queue.width);
		expect(art.train.track.slots.at(-1)! + 64).toBeLessThan(566);
		expect(art.shelf.track.slots.at(-1)! + 50).toBeLessThan(560);
		expect(art.tiles.track.slots.at(-1)! + art.tiles.size).toBeLessThan(528);
	});

	it('the figures call the real methods and speak after each press', () => {
		for (const file of ['tracklist', 'queue', 'train', 'shelf', 'tiles']) {
			const piece = readFileSync(new URL(`./${file}-anatomy.tsui`, import.meta.url), 'utf8');
			expect(piece).toContain('aria-live="polite"');
			expect(piece).toContain('prefers-reduced-motion: reduce');
			expect(piece).toContain("'Escape'");
		}
	});
});

describe('frozen art', () => {
	it('freezes the drawings into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by trial-array.test.ts from trial-array.ts. Run this test with -u to refresh.
import type { drawing } from './trial-array.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(art), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./trial-array.art.ts');
	});

	it('freezes the tiles with their outlines in a sprite file, for the State page (run with -u after editing)', async () => {
		const sprite = spriteArt(compactArt(art.tiles));
		const module = `// Written by trial-array.test.ts from trial-array.ts. Run this test with -u to refresh.
import type { drawing } from './trial-array.ts';

export const tiles: ReturnType<typeof drawing>['tiles'] = ${JSON.stringify(sprite.art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./tiles.art.ts');
		await expect(sprite.svg).toMatchFileSnapshot('./tiles.ink.svg');
	});
});
