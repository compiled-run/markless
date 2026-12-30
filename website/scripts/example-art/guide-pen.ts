// The pen of the host guides: boxes gone round twice, with shading under them, and the browser window they sit in.
import { clipTo, hatch, line, outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import { dot, finish, part, roundRect } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';

export const BAR = 11.6;

export function guidePen(s: Sheet) {
	const ink = (points: P[], w: number, over = 0.4) => void (s.ink += line(points, { w, seed: s.seed++, over, wobble: 0.35 }));
	// Two passes of the pen, the second lighter and a little off, as a hand goes round a box twice.
	const ring = (points: P[], w: number, again = true) => {
		s.ink += outline(points, { w, seed: s.seed++, heavy: 0.9, over: 0.9, wobble: 0.35 });
		if (again) s.ink += outline(points.map(([x, y], i) => [x + (i % 3 ? 0.35 : -0.3), y + (i % 2 ? 0.4 : -0.2)]), { w: w * 0.4, seed: s.seed++, over: 1.4, wobble: 0.6 });
	};
	const tone = (poly: P[], angle: number, gap: number) => void (s.hatch += hatch(poly, angle, gap, s.seed++, { cluster: 5, skip: 0.12, trim: 0.25, bow: 0.3 }));
	// A box on the page: a hair crooked, with pen shading along its bottom and right.
	const field = (x: number, y: number, w: number, h: number, lift = true) => {
		const tilt = ((s.seed % 5) - 2) * 0.13;
		const shape = roundRect(x, y, x + w, y + h, 1.7).map(([px, py]) => [px, py + ((px - x) / w - 0.5) * tilt * 2] as P);
		if (lift) tone([[x + 2, y + h + 0.3], [x + w + 0.2, y + h + 0.3], [x + w + 0.2, y + 2], [x + w + 1.5, y + 3], [x + w + 1.5, y + h + 1.7], [x + 3, y + h + 1.7]], -0.8, 0.6);
		ring(shape, 0.5);
		return shape;
	};
	const browser = (wide: number, high: number) => {
		const frame = roundRect(1.6, 1.6, wide - 3.4, high - 3.4, 4);
		tone([[5, high - 3], [wide - 3, high - 3], [wide - 3, 6], [wide - 1.4, 8], [wide - 1.4, high - 1.2], [7, high - 1.2]], -0.8, 0.75);
		ring(frame, 1);
		ink([[1.8, BAR], [wide - 3.2, BAR + 0.3]], 0.7);
		for (const x of [6.4, 10.4, 14.4]) dot(s, x, 6.7, 1.05);
		ring(roundRect(19.5, 3.7, Math.min(wide - 8, 100), 9.6, 2.9), 0.5);
		return frame;
	};
	return { ink, ring, tone, field, browser };
}

export const drawn = (s: Sheet, wide: number, high: number, paper: P[], marks = ''): string =>
	finish(s, `0 0 ${wide} ${high}`, [paper], marks).replaceAll('stroke-width:.7', 'stroke-width:.3');

// The coloured things of a guide, on a grid of about 44: boxes and rounds coloured in with a pencil.
export const ink = (s: Sheet, points: P[], w = 0.7) => void (s.ink += line(points, { w, seed: s.seed++, over: 0.5, wobble: 0.45 }));
export const curve = (s: Sheet, points: P[], w = 0.7) => void (s.ink += stroke(points, { w, seed: s.seed++, over: 0, wobble: 0.35 }));
export const shade = (s: Sheet, poly: P[]) => void (s.hatch += hatch(poly, -0.8, 0.9, s.seed++, { cluster: 5, skip: 0.12, trim: 0.25, bow: 0.3 }));

/** Lines on the page's own ground, or on paper: chalk in dark, where a line on colour stays dark. */
export const bare = (s: Sheet, marks: () => void): string => part(s, marks).replace('class="oah"', 'class="h"').replace('class="oa"', 'class="i"');

const darker = (hex: string): string => '#' + [1, 3, 5].map((at) => Math.round(parseInt(hex.slice(at, at + 2), 16) * 0.74).toString(16).padStart(2, '0')).join('');

/** One solid thing: it hides what is behind it, is scribbled in with a colour pencil a little off its edges, shaded on its right, and gone round twice. */
export const solid = (s: Sheet, shape: P[], colour?: string, w = 0.75, extra: () => void = () => {}): string =>
	`<path class="p" d="${pathOf(shape, true)}"/>` +
	(colour ? part : bare)(s, () => {
		const [xs, ys] = [shape.map((point) => point[0]), shape.map((point) => point[1])];
		const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
		if (colour) {
			s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(shape.map(([x, y]) => [x + 0.8, y + 0.6]), true)}"/>`;
			s.wash += `<path fill="none" stroke="${darker(colour)}" stroke-width=".55" stroke-linecap="round" opacity=".6" d="${hatch(shape, -0.75, 1.25, s.seed++, { cluster: 6, skip: 0.1, trim: 0.5, bow: 0.5 })}"/>`;
			const side = right - Math.min(5, (right - left) * 0.22);
			if (right - left > 9 && bottom - top > 7) shade(s, clipTo(shape, [[side, top], [right, top], [right, bottom], [side - 2, bottom]]));
		}
		s.ink += outline(shape, { w, seed: s.seed++, heavy: 0.9, over: 1, wobble: 0.45 });
		s.ink += outline(shape.map(([x, y], i) => [x + (i % 3 ? 0.45 : -0.4), y + (i % 2 ? 0.45 : -0.35)]), { w: w * 0.5, seed: s.seed++, over: 1.6, wobble: 0.8 });
		extra();
	});
