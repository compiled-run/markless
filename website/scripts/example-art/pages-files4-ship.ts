// A shipyard for "Add a page by adding a file": the yard with its slipway and crane, and the ship built on it.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-files4-ship.ts
import { BLUE, RED, YELLOW, box, dab, dot, draw, ellipse, finish, loop, part, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { wave } from './computed-chain-kit.ts';
import { save } from './pages-round3-save.ts';

// The yard, 200 x 100: sky, a crane on the left, the slipway sloping from (20, 78) down to the water at x 150, waves.
{
	const s = sheet(44001);
	const ink = part(s, () => {
		dab(s, box(0, 0, 200, 80), '#d6e6ef');
		dab(s, [[0, 80], [150, 80], [150, 100], [0, 100]], '#d8d0c0');
		dab(s, [[150, 80], [200, 80], [200, 100], [150, 100]], '#9cc3dc');
		draw(s, [[0, 80], [150, 80]], 1.5);
		const ramp: P[] = [[18, 80], [150, 80], [150, 86], [18, 86]];
		dab(s, ramp, '#bfae90');
		loop(s, ramp, 1.1);
		for (let x = 26; x < 150; x += 10) draw(s, [[x, 80], [x - 2, 86]], 0.6);
		shade(s, box(0, 87, 150, 100), 0.3, 3);
		for (const y of [84, 90, 96]) draw(s, wave(152, 200, y, 1, 10), 0.8);
		const crane: P[] = [[10, 80], [10, 10], [16, 10], [16, 80]];
		dab(s, crane, YELLOW);
		loop(s, crane, 1.2);
		for (let y = 16; y < 80; y += 8) draw(s, [[10, y], [16, y + 6]], 0.6);
		const jib: P[] = [[8, 10], [96, 10], [96, 14], [8, 14]];
		dab(s, jib, YELLOW);
		loop(s, jib, 1.1);
		for (let x = 14; x < 96; x += 8) draw(s, [[x, 10], [x + 4, 14]], 0.5);
		draw(s, [[86, 14], [86, 34]], 0.7);
		draw(s, [[84, 34], [86, 38], [88, 34]], 0.9);
		loop(s, [[160, 10], [170, 6], [184, 7], [194, 11], [188, 15], [164, 15]], 0.8);
	});
	save('pages-files4-ship-yard', finish(s, '0 0 200 100', [], ink));
}

// The ship, 120 x 60, bow to the right, keel on y 56: a red hull, a white deckhouse, a funnel, portholes.
{
	const s = sheet(44101);
	const ink = part(s, () => {
		const hull: P[] = [[4, 32], [114, 30], [106, 50], [96, 56], [14, 56], [8, 48]];
		dab(s, hull, RED);
		dab(s, [[5, 32], [114, 30], [112, 36], [6, 38]], '#fffaf0');
		loop(s, hull, 1.6);
		draw(s, [[6, 38], [112, 36]], 1);
		draw(s, [[12, 48], [104, 47]], 0.7);
		const house = box(30, 16, 70, 32);
		dab(s, house, '#fffaf0');
		loop(s, house, 1.3);
		for (let x = 36; x < 66; x += 8) loop(s, box(x, 20, x + 4, 25), 0.7);
		const funnel: P[] = [[48, 16], [50, 4], [60, 4], [62, 16]];
		dab(s, funnel, YELLOW);
		loop(s, funnel, 1.1);
		dab(s, box(49.5, 6, 60.5, 9), BLUE);
		draw(s, [[49.5, 9], [60.5, 9]], 0.8);
		for (let x = 20; x < 100; x += 12) {
			dab(s, ellipse(x, 42, 2.4, 2.4, 12), '#d6e6ef');
			loop(s, ellipse(x, 42, 2.4, 2.4, 12), 0.8);
		}
		draw(s, [[100, 30], [104, 18], [108, 30]], 0.9);
		dot(s, 104, 17, 1);
		shade(s, [[80, 38], [112, 36], [104, 50], [96, 56], [80, 56]], -0.9, 2.4);
		draw(s, [[0, 58], [120, 58]], 0.8);
	});
	save('pages-files4-ship-ship', finish(s, '0 0 120 60', [], ink));
}

// The keel blocks the hull rests on, 120 x 6.
{
	const s = sheet(44201);
	const ink = part(s, () => {
		for (let x = 18; x < 100; x += 20) {
			const block = box(x, 0.5, x + 8, 5.5);
			dab(s, block, '#a8703f');
			loop(s, block, 0.9);
		}
	});
	save('pages-files4-ship-blocks', finish(s, '0 0 120 6', [], ink));
}
