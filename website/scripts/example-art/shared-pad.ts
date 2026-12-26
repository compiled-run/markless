// The folding phone's gamepad pair: a two-way pad and a jump button on one half, a capybara crossing a stream to a hot spring on the other.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, finish, onAccent, wave } from './computed-chain-kit.ts';

const FUR = '#c48b58';
const FUR_DEEP = '#9c6a40';
const STONE = '#b8b4aa';
const WATER = '#a6cfe8';
const WARM = '#f2b99a';
const GREY = '#cfd3dc';

const inner = (drawing: string) => drawing.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

// One arm of the pad, 90 x 90, its arrow pointing left; the right arm is the same drawing turned round.
function arm(): string {
	const s = sheet(8101);
	const key = roundRect(6, 10, 86, 80, 16, 8);
	dab(s, key, GREY);
	const marks = onAccent(s, () => {
		loop(s, key, 2);
		const arrow: P[] = [[24, 45], [56, 24], [56, 66]];
		dab(s, arrow, '#2d2a24');
		loop(s, arrow, 1.6);
		shade(s, [[10, 66], [82, 66], [82, 76], [10, 76]], -0.9, 2.2);
	});
	return finish(s, '0 0 90 90', [key], marks);
}

// The jump button, 120 x 120: a round pink key with a hop drawn on it.
function jump(): string {
	const s = sheet(8201);
	const key = ellipse(60, 60, 52, 52, 48);
	dab(s, key, PINK);
	const marks = onAccent(s, () => {
		loop(s, key, 2.2);
		draw(s, arc(60, 78, 28, 34, 200, 340, 16), 2);
		draw(s, [[79, 58], [88, 68], [95, 56]], 2);
		draw(s, [[26, 84], [40, 84]], 1.6);
		draw(s, [[80, 84], [94, 84]], 1.6);
		shade(s, arc(60, 60, 46, 46, 20, 120, 12).concat([[60, 96], [92, 72]]), -0.9, 2.4);
	});
	return finish(s, '0 0 120 120', [key], marks);
}

// A Catmull-Rom curve through the points, for the round shapes.
function smooth(points: P[], closed = false, steps = 6): P[] {
	const out: P[] = [];
	const n = points.length;
	const at = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const c = (a: number, b: number, d: number, e: number) => 0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	if (!closed) out.push(points[n - 1]!);
	return out;
}

const inside = ([x, y]: P, shape: P[]) =>
	shape.reduce((odd, [ax, ay], i) => {
		const [bx, by] = shape[(i + 1) % shape.length]!;
		return (ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay) ? !odd : odd;
	}, false);

// The parts of a closed outline that a shape in front of it leaves showing.
function outside(outline: P[], front: P[]): P[][] {
	const runs: P[][] = [[]];
	for (const point of [...outline, outline[0]!]) {
		if (inside(point, front)) {
			if (runs.at(-1)!.length) runs.push([]);
		} else runs.at(-1)!.push(point);
	}
	return runs.filter((run) => run.length > 1);
}

// Cell centres across the 300-wide stream: stones on 0, 1 and 3, water on 2, the hot spring on 4; the capybara's frame is drawn 93 wide.
const CELL = (i: number) => 47 + i * 46;
const STONE_TOP = 150;
const SURFACE = 175;
const POOL = 162;
const LINE = 2.4;

function stone(s: Sheet, cx: number, seed: number): P[] {
	const w = 16 + (seed % 2);
	const rock = smooth([[cx - w - 3, SURFACE + 6], [cx - w - 1, STONE_TOP + 12], [cx - w + 4, STONE_TOP + 3], [cx - 5, STONE_TOP - 0.6], [cx + 4, STONE_TOP - 0.8], [cx + w - 4, STONE_TOP + 3], [cx + w + 1, STONE_TOP + 12], [cx + w + 3, SURFACE + 6]]);
	dab(s, rock, STONE);
	return rock;
}

// The stream, 300 x 260: three small stones standing out of deep water, the gap where a stone is missing, and a big steaming rock pool at the far end.
function stream(): string {
	const s = sheet(8301);
	const band: P[] = [...wave(0, 300, SURFACE, 2, 30), ...wave(0, 300, 252, 3, 70).reverse()];
	dab(s, band, WATER);
	const rocks = [0, 1, 3].map((i) => stone(s, CELL(i), i));
	const pool = 255;
	const tub = smooth([[pool - 43, SURFACE + 8], [pool - 44, STONE_TOP], [pool - 40, STONE_TOP - 12], [pool - 33, STONE_TOP - 10], [pool - 31, POOL + 8], [pool, POOL + 13], [pool + 31, POOL + 8], [pool + 33, STONE_TOP - 10], [pool + 40, STONE_TOP - 12], [pool + 44, STONE_TOP], [pool + 43, SURFACE + 8]]);
	dab(s, tub, STONE);
	const hot = smooth([[pool - 32, POOL], [pool, POOL - 0.5], [pool + 32, POOL], [pool + 31, POOL + 8], [pool, POOL + 13], [pool - 31, POOL + 8]], true);
	dab(s, hot, WARM);
	const marks = onAccent(s, () => {
		for (const rock of rocks) {
			draw(s, rock, LINE);
			shade(s, rock.slice(Math.floor(rock.length * 0.6)), -0.9, 2.2);
			draw(s, [[rock[0]![0] + 8, STONE_TOP + 9], [rock[0]![0] + 13, STONE_TOP + 6]], 1);
		}
		draw(s, tub, LINE);
		shade(s, tub.slice(Math.floor(tub.length * 0.82)), -0.9, 2.2);
		for (const x of [pool - 40, pool + 37]) draw(s, [[x, STONE_TOP - 2], [x + 2, STONE_TOP + 8]], 1);
		draw(s, wave(pool - 32, pool + 32, POOL, 1, 13), 1.4);
		for (const [x0, x1] of [[CELL(1) + 18, CELL(3) - 18], [CELL(3) + 18, pool - 44]]) draw(s, wave(x0, x1, SURFACE, 2, 30), 1.8);
		draw(s, wave(0, CELL(0) - 19, SURFACE, 2, 30), 1.8);
		for (const [x, y, w] of [[14, 200, 18], [96, 214, 22], [150, 194, 16], [204, 226, 20], [262, 206, 18], [56, 236, 16], [236, 240, 14]] as const)
			draw(s, [[x, y], [x + w, y]], 1);
		for (const [x, y] of [[pool - 22, 88], [pool - 4, 70], [pool + 14, 76], [pool + 28, 92]] as P[])
			draw(s, [[x, y + 46], [x - 6, y + 34], [x + 4, y + 22], [x - 5, y + 10], [x + 2, y]], 1.6);
	});
	return finish(s, '0 0 300 260', [], marks);
}

// The yuzu bobbing in the pool before the capybara gets there, 24 x 20.
function yuzu(): string {
	const s = sheet(8601);
	const fruit = ellipse(12, 10, 8, 7, 20);
	dab(s, fruit, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, fruit, 1.6);
		draw(s, [[12, 3.5], [15, 0.5]], 1.3);
		dot(s, 9, 9, 0.7);
		dot(s, 15, 12, 0.7);
	});
	return finish(s, '0 0 24 20', [], marks);
}

// The capybara, four frames of 56 x 60 facing right, feet at y 46: standing, mid-hop, dunked in the stream, soaking in the pool; the water line is y 58.
function capybara(frame: 'stand' | 'hop' | 'dunk' | 'soak', at: number): string {
	const s = sheet(8401 + at * 31);
	const sunk = frame === 'dunk' || frame === 'soak';
	const dy = sunk ? 22 : frame === 'hop' ? -2 : 0;
	const move = (points: P[]): P[] => points.map(([x, y]): P => [x, y + dy]);
	const body = move(smooth([[6, 27], [16, 20], [30, 19], [38, 22], [41, 33], [37, 41], [14, 42], [4, 37]], true));
	const head = move(smooth([[34, 17], [43, 13], [51, 14], [55, 19], [55.5, 29], [51, 33], [41, 33], [35, 29]], true));
	const ear = move(ellipse(38, 14.5, 3, 2.6, 10));
	const stand: P[][] = [[10, 38], [17, 39], [29, 39], [35, 38]].map(([x, y]) => roundRect(x!, y!, x! + 5, 46, 2, 3));
	const tucked: P[][] = [[6, 37, -3], [13, 38, -1], [30, 38, 1], [37, 37, 3]].map(([x, y, lean]) => [[x!, y!], [x! + 5, y!], [x! + 5 + lean!, 45], [x! + lean!, 45]]);
	const legs = frame === 'stand' ? stand : frame === 'hop' ? tucked : [];
	for (const leg of legs) dab(s, leg, FUR_DEEP);
	dab(s, body, FUR);
	dab(s, head, FUR);
	dab(s, ear, FUR_DEEP);
	const marks = onAccent(s, () => {
		for (const leg of legs) loop(s, leg, 1.1);
		for (const run of outside(body, head)) draw(s, run, 1.6);
		loop(s, head, 1.6);
		loop(s, ear, 1);
		const [ex, ey] = [44, 19 + dy];
		if (frame === 'soak') draw(s, arc(ex, ey + 1, 2.6, 1.8, 200, 340, 6), 1.2);
		else if (frame === 'dunk') {
			loop(s, ellipse(ex, ey, 2.8, 3, 12), 1);
			dot(s, ex + 0.5, ey + 0.4, 1.1);
		} else dot(s, ex, ey, 1.5);
		dot(s, 53.5, 20 + dy, 1.1);
		draw(s, [[50, 29 + dy], [54, 29.5 + dy]], 0.9);
		draw(s, [[46, 24 + dy], [48, 26 + dy]], 0.6);
		shade(s, move(smooth([[12, 38], [30, 39], [38, 34], [38, 40], [20, 41]], true, 3)), -0.9, 2.2);
	});
	const clip = sunk ? `<clipPath id="pad-${frame}"><rect width="56" height="58"/></clipPath>` : '';
	let drawing = `${clip}<g${sunk ? ` clip-path="url(#pad-${frame})"` : ''}>${inner(finish(s, '0 0 56 60', [], marks))}</g>`;
	if (sunk) {
		const w = sheet(8491 + at);
		const marks2 = onAccent(w, () => {
			draw(w, wave(0, 56, 58, 0.8, 12), 1.1);
			if (frame === 'dunk') {
				draw(w, [[4, 52], [0, 46]], 1);
				draw(w, [[52, 50], [56, 44]], 1);
			}
		});
		drawing += inner(finish(w, '0 0 56 60', [], marks2));
	}
	if (frame === 'soak') {
		const y = sheet(8497);
		const fruit = ellipse(41, 32, 5.5, 4.8, 18);
		dab(y, fruit, YELLOW);
		const marks3 = onAccent(y, () => {
			loop(y, fruit, 1.1);
			draw(y, [[41, 27.5], [43, 25]], 1);
			dot(y, 38.5, 31, 0.5);
			dot(y, 43.5, 33.5, 0.5);
		});
		drawing += inner(finish(y, '0 0 56 60', [], marks3));
	}
	return frame === 'soak' ? `<g transform="translate(28 58) scale(0.74) translate(-28 -58)">${drawing}</g>` : drawing;
}

function capybaras(): string {
	const frames = (['stand', 'hop', 'dunk', 'soak'] as const).map((frame, at) => `<g transform="translate(${at * 56} 0)">${capybara(frame, at)}</g>`);
	return finish(sheet(8400), '0 0 224 60', []).replace('</svg>', `${frames.join('')}</svg>`);
}

// The splash where the capybara went in, 60 x 40, its foot on the water line.
function splash(): string {
	const s = sheet(8501);
	const drops: P[][] = [ellipse(12, 14, 3, 4, 10), ellipse(30, 6, 3.5, 4.5, 10), ellipse(48, 13, 3, 4, 10), ellipse(21, 22, 2.4, 3, 8), ellipse(40, 21, 2.4, 3, 8)];
	for (const drop of drops) dab(s, drop, BLUE);
	const marks = onAccent(s, () => {
		for (const drop of drops) loop(s, drop, 1);
		draw(s, [[16, 38], [12, 28], [6, 24]], 1.2);
		draw(s, [[30, 38], [30, 24]], 1.2);
		draw(s, [[44, 38], [48, 28], [54, 24]], 1.2);
	});
	return finish(s, '0 0 60 40', [], marks);
}

write('shared-pad-arm', arm());
write('shared-pad-jump', jump());
write('shared-pad-stream', stream());
write('shared-pad-capybara', capybaras());
write('shared-pad-splash', splash());
write('shared-pad-yuzu', yuzu());
