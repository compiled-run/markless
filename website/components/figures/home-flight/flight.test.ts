import { expect, it } from 'vitest';
import { advance, flap, initial, switchTo, gate, birdX, type Flight } from './flight.ts';
import { drawings } from './drawings.ts';

function run(start: Flight, ms: number, frame = 10) {
	let bird = start;
	for (let elapsed = frame; elapsed <= ms; elapsed += frame) bird = advance(bird, start.time + elapsed);
	return bird;
}

it('waits to launch, rises with a flap, falls under gravity and lifts again', () => {
	expect(advance(initial, 500)).toBe(initial);
	const start = flap(initial, 500);
	const high = run(start, 260);
	const low = run(high, 310);
	expect(high.y).toBeLessThan(start.y - 28);
	expect(low.y).toBeGreaterThan(start.y);
	expect(run(flap(low, low.time), 190).y).toBeLessThan(low.y);
	expect(run(start, 600, 20).y).toBeCloseTo(run(start, 600, 10).y);
});

it('keeps the cups moving through taps between frames, even at top speed', () => {
	for (const score of [0, 10, 20, 100]) {
		const start = { ...flap(initial, 1000), score, distance: gate(score).x - birdX - 115 };
		for (const dt of [1000 / 120, 1000 / 60, 1000 / 30]) {
			const end = start.time + dt;
			const coast = advance(start, end);
			for (const fraction of [.1, .5, .99]) {
				const tap = start.time + dt * fraction;
				const lifted = flap(start, tap);
				expect(lifted.y).toBeCloseTo(advance(start, tap).y, 8);
				expect(advance(lifted, end).distance).toBeCloseTo(coast.distance, 8);
			}
		}
	}
});

it('resolves a hit before a late flap can rescue the bird or restart the run', () => {
	const edge = { ...flap(initial, 50), y: 263, velocity: 300 };
	expect(flap(edge, 60)).toEqual(advance(edge, 60));
	const path = 5.5;
	const { x, center, gap } = gate(1, path);
	const near = { ...edge, score: 1, distance: x - birdX - 55, y: center + gap / 2 - 27 };
	expect(advance(near, 65, path).phase).toBe('falling');
	expect(flap(near, 65, path)).toEqual(advance(near, 65, path));
});

it('loses on an unassisted fall and restarts with one tap', () => {
	const lost = run(flap(initial, 0), 2000);
	expect(lost.phase).toBe('over');
	expect(lost.score).toBe(0);
	const retry = flap(lost, 3000);
	expect(retry.phase).toBe('flying');
	expect(retry.distance).toBe(0);
	expect(retry.y).toBe(initial.y);
});

it('only credits cleared stacks and keeps a personal best on each screen', () => {
	let bird = flap(initial, 0);
	for (let i = 0; i < 4; i++) bird = flap(run(bird, 540), bird.time + 540);
	expect(bird.score).toBe(1);
	expect(run(bird, 1800).best.browser).toBe(1);
	const phone = switchTo(bird, 'phone');
	expect(phone.phase).toBe('ready');
	expect(phone.score).toBe(0);
	expect(phone.best.phone).toBe(0);
	expect(switchTo(phone, 'browser').best.browser).toBe(1);
});

it('hits either stack, clears a clean opening, and recycles obstacles beyond the screen', () => {
	const start = flap(initial, 0);
	const { x, center, gap } = gate(0);
	const near = { ...start, distance: x - birdX, velocity: 0 };
	for (const y of [center - gap / 2, center + gap / 2]) {
		expect(advance({ ...near, y }, 12).phase).toBe('falling');
	}
	expect(advance({ ...near, y: center }, 12).phase).toBe('flying');
	for (let i = 0; i < 90; i++) {
		const next = gate(i + 1);
		expect(next.gap).toBeGreaterThan(100);
		expect(Math.abs(next.center - gate(i).center)).toBeLessThan(84);
	}
});

it('keeps the hand-drawn flight layers together', async () => {
	await expect(drawings()).toMatchFileSnapshot('./flight.ink.svg');
});
