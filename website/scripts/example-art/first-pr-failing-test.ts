// A red bike inner tube dunked in a glass tank of water on a workbench, a stream of bubbles rising from the one hole in it.
// Run from website/: node --experimental-strip-types scripts/example-art/first-pr-failing-test.ts
import { outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'first-pr-failing-test';
const VIEW = '0 0 200 96';

// Each shape is its own layer: an opaque fill, then its dark ink, so later shapes cover earlier lines; the scene keeps its colors in both themes.
function layers(s: Sheet) {
	const out: string[] = [];
	const take = (fill: string, marks: () => void) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		marks();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		out.push(fill + (h ? `<path class="oah" d="${h}"/>` : '') + (i ? `<path class="oa" d="${i}"/>` : ''));
	};
	const ring = (pts: P[], w: number) => void (s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	const ink = (pts: P[], w: number) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0 }));
	return {
		out,
		ring,
		ink,
		hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap),
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		piece: (pts: P[], color: string, w: number, extra: () => void = () => {}) =>
			take(`<path fill="${color}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		bare: (marks: () => void) => take('', marks),
	};
}

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const FRAME = roundRect(2, 2, 198, 94, 6);
const WATER = '#5fb0dc';
const SURFACE = 30;
const TUBE = { x: 100, y: 49, r: 24, hole: 11 };

write(
	`${NAME}-scene`,
	(() => {
		const s = sheet(71001);
		const l = layers(s);
		l.piece(box(0, 0, 200, 96), '#f2c66d', 0, () => {
			for (const x of [24, 52, 80, 120, 148, 176]) l.ink([[x, 4], [x + 0.4, 74]], 0.45);
		});
		l.piece(box(0, 84, 200, 96), '#c98f5a', 1.1);
		for (const x of [30, 170]) l.piece(box(x - 4, 84, x + 4, 96), '#7a4e34', 1.2);
		l.piece(box(0, 76, 200, 84), '#a8714a', 1.4, () => l.hatch(box(2, 81, 198, 83.6), 0.1, 1.4));
		// The pump leans on the wall at the left.
		l.piece(roundRect(16, 36, 26, 76, 2), '#4a9a6a', 1.3, () => l.hatch(box(22.6, 37, 25.4, 75), -1.2, 1.3));
		l.piece(box(19.6, 26, 22.4, 36), '#c7ccd2', 1);
		l.piece(roundRect(12, 22.6, 30, 26.6, 2), '#2d2a24', 0);
		l.piece(roundRect(11, 73, 31, 77, 1.6), '#2d2a24', 0);
		// The tank: air above the water, water below, the tube in front of the back glass.
		l.piece(box(46, 12, 154, SURFACE), '#dff1f6', 0);
		l.piece(box(46, SURFACE, 154, 76), WATER, 0, () => l.hatch(box(48, 60, 152, 75), 0.15, 3.2));
		l.piece(ellipse(TUBE.x, TUBE.y, TUBE.r, TUBE.r, 40), '#b0434d', 1.8, () => l.hatch(arc(TUBE.x, TUBE.y, TUBE.r - 2, TUBE.r - 2, -40, 60, 10), -0.8, 1.6));
		l.piece(ellipse(TUBE.x, TUBE.y, TUBE.hole, TUBE.hole, 28), WATER, 1.6);
		const lift = (Math.acos((TUBE.y - SURFACE) / TUBE.r) * 180) / Math.PI;
		l.piece(arc(TUBE.x, TUBE.y, TUBE.r, TUBE.r, 270 - lift, 270 + lift, 14), '#e0544a', 1.8);
		l.piece(roundRect(97.6, 19, 102.4, 26.4, 1), '#c7ccd2', 1.2);
		l.bare(() => {
			l.ink(Array.from({ length: 27 }, (_, i) => [46 + i * 4, SURFACE + Math.sin(i * 1.3) * 0.5] as P), 1.1);
			l.dot(TUBE.x + TUBE.r - 2, TUBE.y + 1, 1.8);
		});
		l.bare(() => {
			l.ring(box(46, 12, 154, 76), 1.8);
			l.ink([[50, 18], [50, 70]], 0.8);
		});
		// The patch kit on the bench at the right.
		l.piece(roundRect(160, 62, 188, 76, 1.6), '#3f7fbf', 1.4, () => l.hatch(box(183, 63, 187, 75), -1.2, 1.3));
		l.piece(roundRect(158.4, 59, 189.6, 63.4, 1.4), '#2f6aa6', 1.3);
		l.piece(box(164, 66, 182, 71.6), '#ffd84d', 1, () => l.ink([[170.6, 67.4], [170.6, 70.4]], 0.8));
		l.piece([[161, 72], [173, 72], [172, 76], [160, 76]], '#f08a3c', 1.1);
		l.bare(() => l.ring(FRAME, 1.6));
		const clip = `<clipPath id="fpft"><path d="${pathOf(FRAME, true)}"/></clipPath>`;
		const last = l.out.pop()!;
		return finish(s, VIEW, [], `${clip}<g clip-path="url(#fpft)">${l.out.join('')}</g>${last}`);
	})(),
);

// The bubbles from the hole to the surface, on the same box so the page can stack them over the scene.
write(
	`${NAME}-bubbles`,
	(() => {
		const s = sheet(71501);
		const l = layers(s);
		for (const [x, y, r] of [[128.4, 46, 2], [131.2, 40, 2.6], [129.8, 34, 3]] as const)
			l.piece(ellipse(x, y, r, r, 14), '#ffffff', 1.1);
		l.bare(() => {
			l.ink(arc(130.4, SURFACE - 0.6, 5.4, 1.6, 190, 350, 8), 1);
			l.ink([[137, 25.2], [139.6, 22.6]], 1);
			l.ink([[124, 25.2], [121.4, 22.6]], 1);
		});
		return finish(s, VIEW, [], l.out.join(''));
	})(),
);
