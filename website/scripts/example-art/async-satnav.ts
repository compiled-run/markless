// Rerouting, for the Async "the old answer stays" sample: a sat-nav with a small town on its screen (streets, a river with two bridges, a park, Gran's cottage and its pin), a car seen from above, and the route ribbon.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent, wave } from './computed-chain-kit.ts';

// The device is 240 x 330 with its screen at x 10 to 230, y 10 to 302; the strip at the top of the screen ends at y 44.
// The streets match roads.ts: down at x 30, 90, 150, 210; across at y 80, 140, 200, 260. The river runs across between y 140 and 200, bridged on the streets at x 30 and 150. Gran's pin stands at (180, 260).
const SCREEN = { x0: 10, y0: 10, x1: 230, y1: 302 };
const STRIP = 44;
const DOWN = [30, 90, 150, 210];
const ACROSS = [80, 140, 200, 260];
const BRIDGES = [30, 150];
const HALF = 7;
const RIVER = [147, 193];
const GRAN: P = [180, 260];

function device(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	let marks = '';

	// The case, its screen, the strip at the top where the time and street show, and the speaker and light below.
	const body = roundRect(3, 3, 237, 327, 18);
	const screen = roundRect(SCREEN.x0, SCREEN.y0, SCREEN.x1, SCREEN.y1, 7);
	paper.push(body);
	loop(s, body, 2.2);
	loop(s, screen, 1.6);
	shade(s, [[4, 303], [236, 303], [232, 326], [8, 326]], -0.9, 1.8);
	draw(s, [[SCREEN.x0, STRIP], [SCREEN.x1, STRIP + 0.3]], 1.2);
	for (let x = 186; x <= 222; x += 6) for (const y of [311, 318]) dot(s, x, y, 1);
	const light = ellipse(24, 315, 3, 3, 12);
	dab(s, light, GREEN);
	marks += onAccent(s, () => loop(s, light, 0.9));

	// The river between the two streets either side of it, broken by the bridges.
	const gaps = [SCREEN.x0 + 1, ...BRIDGES.flatMap((x) => [x - HALF - 2, x + HALF + 2]), SCREEN.x1 - 1].filter((x) => x >= SCREEN.x0);
	for (let k = 0; k + 1 < gaps.length; k += 2) {
		const [x0, x1] = [gaps[k] ?? 0, gaps[k + 1] ?? 0];
		if (x1 - x0 < 2) continue;
		dab(s, box(x0, RIVER[0], x1, RIVER[1]), BLUE);
		marks += onAccent(s, () => {
			for (let y = RIVER[0] + 9; y < RIVER[1] - 4; y += 11) draw(s, wave(x0 + 3, x1 - 3, y, 1.3, 10), 0.8);
		});
		for (const y of RIVER) draw(s, [[x0, y], [x1, y + 0.3]], 1.3);
	}

	// Each bridge: its deck over the water and a rail with posts on both sides.
	for (const x of BRIDGES) {
		for (const side of [-1, 1]) {
			const rail = x + side * (HALF + 1.5);
			draw(s, [[rail, RIVER[0] - 3], [rail, RIVER[1] + 3]], 1.5);
			for (let y = RIVER[0] + 3; y < RIVER[1]; y += 7) draw(s, [[rail, y], [rail + side * 2.5, y]], 0.8);
		}
		for (let y = RIVER[0] + 2; y < RIVER[1]; y += 5) draw(s, [[x - HALF + 1, y], [x + HALF - 1, y + 0.3]], 0.5);
	}

	// The blocks between the streets; the river row has none.
	const cols = [SCREEN.x0 + 2, ...DOWN, SCREEN.x1 - 2];
	const rows = [STRIP + 2, ...ACROSS, SCREEN.y1 - 2];
	let n = 0;
	for (let r = 0; r + 1 < rows.length; r++) {
		if (rows[r] === 140) continue;
		for (let c = 0; c + 1 < cols.length; c++) {
			const x0 = (cols[c] ?? 0) + (c === 0 ? 0 : HALF);
			const x1 = (cols[c + 1] ?? 0) - (c + 1 === cols.length - 1 ? 0 : HALF);
			const y0 = (rows[r] ?? 0) + (r === 0 ? 0 : HALF);
			const y1 = (rows[r + 1] ?? 0) - (r + 1 === rows.length - 1 ? 0 : HALF);
			const block = roundRect(x0, y0, x1, y1, 4);
			loop(s, block, 1.2);
			n++;
			const wide = x1 - x0;
			const tall = y1 - y0;
			if (wide < 20) continue;
			if (c === 2 && r === 1) {
				// The park, with trees and a pond.
				dab(s, roundRect(x0 + 3, y0 + 3, x1 - 3, y1 - 3, 4), GREEN);
				marks += onAccent(s, () => {
					for (const [tx, ty] of [[x0 + 11, y0 + 11], [x1 - 12, y0 + 13], [x0 + 13, y1 - 12]] as P[]) {
						const crown = Array.from({ length: 14 }, (_, i) => {
							const a = (i / 14) * Math.PI * 2;
							const r = i % 2 ? 5.4 : 7;
							return [tx + Math.cos(a) * r, ty + Math.sin(a) * r] as P;
						});
						loop(s, crown, 1.1);
						dot(s, tx, ty, 1.1);
					}
					loop(s, ellipse(x1 - 14, y1 - 12, 8, 5, 16), 1);
					draw(s, wave(x1 - 19, x1 - 9, y1 - 12, 0.8, 5), 0.6);
				});
				continue;
			}
			if (c === 3 && r === 4) continue;
			// Roofs seen from above: a box and its ridge, two to a block where they fit.
			const count = tall > 30 ? 2 : 1;
			for (let k = 0; k < count; k++) {
				const across = (n + k) % 2 === 0;
				const rx0 = x0 + 5 + (k % 2) * (wide / 2 - 2) * Number(count > 1 && tall <= 30);
				const ry0 = y0 + 4 + k * (tall / 2);
				const rx1 = Math.min(x1 - 5, rx0 + (across ? wide - 22 : 18));
				const ry1 = Math.min(y1 - 4, ry0 + (count > 1 ? tall / 2 - 7 : tall - 8));
				if (rx1 - rx0 < 6 || ry1 - ry0 < 6) continue;
				const roof = box(rx0, ry0, rx1, ry1);
				loop(s, roof, 1);
				const flat = rx1 - rx0 > ry1 - ry0;
				const mid = flat ? (ry0 + ry1) / 2 : (rx0 + rx1) / 2;
				if (flat) {
					draw(s, [[rx0 + 1, mid], [rx1 - 1, mid]], 0.8);
					shade(s, box(rx0 + 0.5, mid, rx1 - 0.5, ry1 - 0.5), -0.9, 2.1);
				} else {
					draw(s, [[mid, ry0 + 1], [mid, ry1 - 1]], 0.8);
					shade(s, box(mid, ry0 + 0.5, rx1 - 0.5, ry1 - 0.5), -0.9, 2.1);
				}
			}
		}
	}

	// Gran's cottage, just below her pin: a pink roof, a door path and a chimney with smoke.
	const cottage = box(164, 274, 196, 294);
	dab(s, cottage, PINK);
	marks += onAccent(s, () => {
		loop(s, cottage, 1.4);
		draw(s, [[164, 284], [196, 284]], 1);
		for (let x = 168; x < 196; x += 5) draw(s, [[x, 275], [x, 283]], 0.6);
	});
	draw(s, [[180, 268], [180, 273]], 0.9);
	loop(s, box(188, 287, 193, 292), 0.9);
	draw(s, [[198, 290], [201, 286], [199, 282], [202, 278]], 0.8);

	// The pin: its point on Gran's spot on the street, its head above it.
	const pin: P[] = [[GRAN[0], GRAN[1] - 1], ...arc(GRAN[0], GRAN[1] - 19, 10, 10, 125, 415, 20)];
	dab(s, pin, PINK);
	marks += onAccent(s, () => {
		loop(s, pin, 1.5);
		loop(s, ellipse(GRAN[0], GRAN[1] - 19, 3.8, 3.8, 12), 1);
	});
	return finish(s, '0 0 240 330', paper, marks);
}

// The car from above, nose up, in a 44 x 44 box: the body 22 x 34 in the middle.
function car(): string {
	const s = sheet(7201);
	const body = roundRect(11, 5, 33, 39, 7);
	dab(s, body, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, body, 1.6);
		loop(s, roundRect(13.5, 13, 30.5, 20, 2.5), 1.1);
		loop(s, roundRect(14, 30, 30, 35, 2), 1);
		shade(s, box(14, 13.5, 30, 19.5), -0.9, 1.5);
		draw(s, [[13.5, 22], [30.5, 22]], 0.7);
		for (const x of [14.5, 29.5]) dot(s, x, 7, 1.2);
	});
	for (const [x, y] of [[9, 12], [35, 12], [9, 31], [35, 31]] as P[]) loop(s, box(x - 1.8, y - 4, x + 1.8, y + 4), 1.1);
	return finish(s, '0 0 44 44', [], marks);
}

// One tile of the route, 20 x 10, laid end to end along the street: a ribbon with a chevron pointing the way.
function ribbon(): string {
	const s = sheet(7301);
	const band = box(-1, 1.2, 21, 8.8);
	dab(s, band, BLUE);
	const marks = onAccent(s, () => {
		draw(s, [[-1, 1.2], [21, 1.2]], 1);
		draw(s, [[-1, 8.8], [21, 8.8]], 1);
		draw(s, [[8, 3], [12, 5], [8, 7]], 1.1);
	});
	return finish(s, '0 0 20 10', [], marks);
}

write('as-satnav-device', device());
write('as-satnav-car', car());
write('as-satnav-route', ribbon());
