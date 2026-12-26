// The hermit crab for the Shared "stays while the user moves between pages" round: three tide pools, the crab in its shell, and the trinkets it wears.
import { PINK, YELLOW, arc, dab, draw, dot, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, finish, onAccent, wave } from './computed-chain-kit.ts';

const SAND = '#f2cf8c';
const GLASS = '#a8d8c0';

// A pool is 240 x 140: the water's rim is an oval about (120, 102), the crab stands at x 40 to 130, the trinket at (196, 72).
function pool(kind: 'rocks' | 'weeds' | 'sand', seed: number): string {
	const s = sheet(seed);
	const rim = ellipse(120, 104, 114, 30, 40).map(([x, y], i): P => [x, y + Math.sin(i * 1.7) * 1.6]);
	loop(s, rim, 1.7);
	for (const y of [100, 112, 122]) draw(s, wave(40 + (y % 3) * 8, 200 - (y % 5) * 6, y, 1.2, 22), 0.7);
	shade(s, [[12, 104], [40, 82], [120, 76], [200, 82], [228, 104], [200, 92], [120, 86], [40, 92]], -0.5, 2.2);
	const shapes: P[][] = [];
	// The ledge the trinket waits on.
	const ledge = ellipse(198, 80, 26, 9, 18);
	shapes.push(ledge);
	loop(s, ledge, 1.4);
	shade(s, ellipse(204, 84, 18, 5, 12), -0.9, 1.8);
	if (kind === 'rocks')
		for (const [x, y, rx, ry] of [[22, 80, 16, 14], [44, 74, 12, 10], [162, 74, 8, 6]] as const) {
			const rock = ellipse(x, y, rx, ry, 16).map(([px, py], i): P => [px, py + (i % 3) * 0.8]);
			shapes.push(rock);
			loop(s, rock, 1.5);
			shade(s, ellipse(x + rx * 0.3, y + ry * 0.3, rx * 0.6, ry * 0.5, 10), -0.9, 1.7);
		}
	let marks = '';
	if (kind === 'weeds')
		for (const [x, lean, h] of [[16, 1, 54], [30, -1, 42], [166, 1, 30], [232, -1, 48]] as const) {
			const left: P[] = Array.from({ length: 8 }, (_, i) => [x + Math.sin(i * 0.8) * 4 * lean - 3, 100 - (i * h) / 7]);
			const right: P[] = Array.from({ length: 8 }, (_, i) => [x + Math.sin(i * 0.8) * 4 * lean + 3, 100 - (i * h) / 7]).reverse();
			const frond = [...left, [x + 6 * lean, 100 - h - 6] as P, ...right];
			dab(s, frond, GREEN);
			marks += onAccent(s, () => {
				loop(s, frond, 1.1);
				draw(s, left.map(([px, py]): P => [px + 3, py]), 0.6);
			});
		}
	if (kind === 'sand') {
		for (const [x, y] of [[20, 70], [60, 66], [160, 62], [226, 66]] as P[]) draw(s, arc(x, y, 12, 3, 200, 340, 8), 0.8);
		for (const [x, y] of [[36, 76], [140, 70], [176, 64], [90, 70]] as P[]) dot(s, x, y, 0.9);
		const star: P[] = Array.from({ length: 10 }, (_, i) => {
			const r = i % 2 ? 4 : 10;
			const a = (i * Math.PI) / 5 - Math.PI / 2;
			return [26 + Math.cos(a) * r, 74 + Math.sin(a) * r * 0.7];
		});
		dab(s, star, YELLOW);
		marks += onAccent(s, () => loop(s, star, 1.1));
	}
	return finish(s, '0 16 240 124', shapes, marks);
}

// The crab in its shell, 100 x 76, facing right; its feet touch y 74.
function crab(): string {
	const s = sheet(7301);
	const shell = ellipse(40, 40, 32, 28, 36).map(([x, y], i): P => [x, y + (i % 4 === 0 ? 0.8 : 0)]);
	const tip: P[] = [[16, 22], [6, 8], [26, 14]];
	const spiral: P[] = Array.from({ length: 40 }, (_, i) => {
		const a = i * 0.32 + 0.8;
		const r = 2 + i * 0.58;
		return [40 + Math.cos(a) * r, 40 + Math.sin(a) * r * 0.9];
	});
	const body: P[] = [[66, 40], [80, 34], [90, 42], [90, 58], [78, 64], [66, 60]];
	const claw: P[] = [[84, 50], [96, 44], [100, 52], [93, 56], [99, 60], [88, 66], [82, 60]];
	dab(s, [...shell, ...tip], SAND);
	dab(s, body, RED);
	dab(s, claw, RED);
	const marks = onAccent(s, () => {
		loop(s, shell, 1.8);
		loop(s, tip, 1.4);
		draw(s, spiral, 1);
		shade(s, ellipse(46, 56, 20, 8, 12), -0.9, 2);
		loop(s, body, 1.5);
		loop(s, claw, 1.5);
		draw(s, [[96, 44], [92, 52]], 0.9);
		draw(s, arc(78, 50, 6, 4, 20, 160, 6), 0.8);
	});
	for (const [x, y] of [[74, 37], [83, 36]] as P[]) {
		draw(s, [[x, y], [x + 1.5, y - 13]], 1.3);
		dot(s, x + 1.5, y - 15, 2.6);
	}
	for (const [x0, lean] of [[68, -1], [75, 0], [82, 1]] as const)
		draw(s, [[x0, 62], [x0 + 5 + lean * 2, 67], [x0 + 3 + lean * 4, 74]], 1.4);
	return finish(s, '0 0 104 76', [], marks);
}

// A bottle cap, 24 x 24, crimped.
function cap(): string {
	const s = sheet(7331);
	const ring: P[] = Array.from({ length: 42 }, (_, i) => {
		const a = (i / 42) * Math.PI * 2;
		const r = i % 2 ? 10 : 11.6;
		return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r];
	});
	dab(s, ring, RED);
	return finish(s, '-3 -3 30 30', [], onAccent(s, () => {
		loop(s, ring, 1.3);
		loop(s, ellipse(12, 12, 7, 7, 18), 0.9);
		draw(s, arc(12, 12, 4, 4, 200, 300, 6), 0.8);
	}));
}

// A rounded piece of sea glass, 24 x 20.
function glass(): string {
	const s = sheet(7351);
	const piece: P[] = [[3, 10], [6, 3], [15, 2], [22, 7], [21, 15], [12, 18], [4, 16]];
	dab(s, piece, GLASS);
	return finish(s, '-2 -2 28 24', [], onAccent(s, () => {
		loop(s, piece, 1.3);
		draw(s, [[8, 6], [13, 5]], 0.9);
		draw(s, [[7, 9], [9, 8]], 0.7);
	}));
}

// A paper drink umbrella, 24 x 32, its stick down.
function umbrella(): string {
	const s = sheet(7371);
	const canopy: P[] = [...arc(12, 13, 11, 9, 180, 360, 14), [12, 13]];
	dab(s, canopy, PINK);
	draw(s, [[12, 13], [12, 31]], 1.3);
	return finish(s, '-2 -1 28 34', [], onAccent(s, () => {
		loop(s, canopy, 1.3);
		for (const x of [5, 12, 19]) draw(s, [[12, 4], [x, 13]], 0.7);
		loop(s, roundRect(10.6, 2, 13.4, 4.4, 1), 0.8);
	}));
}

write('spages2-pool-rocks', pool('rocks', 7201));
write('spages2-pool-weeds', pool('weeds', 7221));
write('spages2-pool-sand', pool('sand', 7241));
write('spages2-crab', crab());
write('spages2-cap', cap());
write('spages2-glass', glass());
write('spages2-umbrella', umbrella());
