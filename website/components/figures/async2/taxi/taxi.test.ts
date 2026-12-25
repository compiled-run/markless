import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { beside, CORNERS, describeCall, describeEmpty, describePickup, describeSame, dispatched, nearest, next, overtaken, placeOf, PULL_MS, sendTaxi, tripOf } from './model.ts';
import { drawing, SPOTS, START } from './taxi.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-newest-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./taxi-anatomy.tsrx', import.meta.url), 'utf8');

afterEach(() => {
	vi.useRealTimers();
});

describe('two taxis where only the one for your newest corner picks you up', () => {
	it('takes a fixed time to reach each corner, and answers at once before the pin is down', async () => {
		expect(CORNERS.map((corner) => corner.trip)).toEqual([1000, 1500, 2000, 2500]);
		expect(tripOf('')).toBe(0);
		vi.useFakeTimers();
		let answer: unknown;
		void sendTaxi('oak').then((value) => (answer = value));
		await vi.advanceTimersByTimeAsync(1499);
		expect(answer).toBeUndefined();
		await vi.advanceTimersByTimeAsync(1);
		expect(answer).toBe('oak');
	});

	it('drives at one speed, so each corner is as far along the street as its trip is long', () => {
		const speeds = CORNERS.map((corner, i) => ((SPOTS[i] ?? 0) - START) / corner.trip);
		for (const speed of speeds) expect(speed).toBeCloseTo(speeds[0] ?? 0, 6);
		const cab = dispatched(1, 'fig', 270);
		expect(cab.drive + PULL_MS).toBe(tripOf('fig'));
	});

	it('picks you up only in the taxi for the newest call, and sends every older one away', () => {
		const fig = dispatched(1, 'fig', 270);
		expect(next(fig, 1)?.phase).toBe('pull');
		expect(next(fig, 2)?.phase).toBe('leave');
		expect(next({ ...fig, phase: 'pull' }, 1)?.phase).toBe('parked');
		expect(next({ ...fig, phase: 'parked' }, 1)).toBeUndefined();
		expect(next({ ...fig, phase: 'leave' }, 2)).toBeUndefined();
		expect(overtaken({ ...fig, phase: 'pull' }).phase).toBe('leave');
		expect(overtaken(fig).phase).toBe('drive');
		expect(fig.lane).not.toBe(dispatched(2, 'elm', 75).lane);
	});

	it('lands a drop on the nearest corner, and steps along the street with the arrow keys', () => {
		expect(nearest(10, [75, 140, 205, 270])).toBe('elm');
		expect(nearest(160, [75, 140, 205, 270])).toBe('oak');
		expect(nearest(180, [75, 140, 205, 270])).toBe('ash');
		expect(nearest(400, [75, 140, 205, 270])).toBe('fig');
		expect(beside('', 1)).toBe('elm');
		expect(beside('elm', 1)).toBe('oak');
		expect(beside('fig', 1)).toBe('fig');
		expect(beside('oak', -1)).toBe('elm');
		expect(placeOf('')).toBe(0);
		expect(placeOf('ash')).toBe(3);
	});

	it('says what each change did', () => {
		const fig = dispatched(1, 'fig', 270);
		const elm = dispatched(2, 'elm', 75);
		expect(describeCall(fig, [])).toBe('You wait at Fig. A taxi is on its way, 2.5 seconds out.');
		expect(describeCall(elm, [fig])).toBe('You wait at Elm. A taxi is on its way, 1 second out. The taxi for Fig is still driving there.');
		expect(describeEmpty(fig)).toBe('The taxi for Fig got there after you moved, and drove off empty.');
		expect(describePickup(elm)).toBe('Your taxi is at Elm.');
		expect(describeSame('oak')).toBe('You are already waiting at Oak.');
	});

	it('shows your taxi from a real async computed value, without branching on the answer', () => {
		expect(piece).toContain('const taxi = computed(async () => sendTaxi(pickup));');
		expect(piece).toMatch(/@try \{\s*<g class="ride" data-corner=\{taxi\}/);
		expect(piece).toContain('@pending {');
		expect(piece).not.toContain('@if');
		expect(piece).not.toContain('setTimeout');
		expect(piece).toContain('role="slider"');
	});

	it('is accessible, still until moved, and keeps its keyframes to itself', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes taxi-/);
	});

	it('draws the same street every time, and stays small', () => {
		expect(art.street.blockInk.length).toBeGreaterThan(5000);
		expect(art.taxi.ink.length).toBeGreaterThan(1500);
		expect(art.spots).toHaveLength(CORNERS.length);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(120_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import TaxiAnatomy from '../components/figures/async2/taxi/taxi-anatomy.tsrx';");
		expect(page).toContain('<TaxiAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by taxi.test.ts from taxi.ts. Run the figure tests with -u to refresh.
import type { drawing } from './taxi.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./taxi.art.ts');
	});
});
