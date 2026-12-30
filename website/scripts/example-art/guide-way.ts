// The top of a host's guide: the app on your computer, and the same app on other people's phones. The host's own mark stands in the gap between them.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-way.ts
import { outline } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { bare, curve, drawn, ink, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const [WIDE, HIGH] = [200, 66];

/** A coloured thing on the page's own ground: its edge is chalk in dark. */
const rimmed = (s: Sheet, shape: P[], colour: string, w: number): string =>
	solid(s, shape, colour, 0.2) + bare(s, () => void (s.ink += outline(shape, { w, seed: s.seed++, heavy: 0.9, over: 1, wobble: 0.45 })));

const pizza = (s: Sheet, x: number, y: number, r: number): string => {
	const slices = () => {
		for (const turn of [0.3, 1.35, 2.4]) {
			const [dx, dy] = [Math.cos(turn) * r * 0.8, Math.sin(turn) * r * 0.8];
			curve(s, [[x - dx, y - dy], [x, y + 0.2], [x + dx, y + dy]], 0.5);
		}
	};
	const toppings = ([[0.1, -0.5], [0.5, 0.05], [0.2, 0.5], [-0.45, 0.35], [-0.5, -0.2]] as P[]).map(([dx, dy]) => solid(s, ellipse(x + dx * r, y + dy * r, r * 0.13, r * 0.13, 10), '#e0533f', 0.4));
	return rimmed(s, ellipse(x, y, r, r, 30), '#e0a04a', 0.9) + solid(s, ellipse(x, y, r * 0.8, r * 0.8, 26), '#ffd45e', 0.5, slices) + toppings.join('');
};

const turned = (points: P[], [cx, cy]: P, by: number): P[] => points.map(([x, y]) => [cx + (x - cx) * Math.cos(by) - (y - cy) * Math.sin(by), cy + (x - cx) * Math.sin(by) + (y - cy) * Math.cos(by)]);

const phone = (s: Sheet, x: number, y: number, by: number): string => {
	const at = (points: P[]) => turned(points, [x, y], by);
	shade(s, at([[x - 9, y + 20.6], [x + 13.4, y + 20.6], [x + 13.4, y - 15], [x + 16, y - 12], [x + 16, y + 23.4], [x - 6, y + 23.4]]));
	const body = solid(s, at(roundRect(x - 12, y - 20, x + 12, y + 20, 3.4)), undefined, 1.1, () => curve(s, at([[x - 3, y - 17], [x + 3, y - 17]]), 0.9));
	return body + pizza(s, ...at([[x, y - 3.4]])[0]!, 8) + rimmed(s, at(roundRect(x - 7.4, y + 8.4, x + 7.4, y + 14, 1.6)), '#6ea2f5', 0.7);
};

// A dashed pencil line along a curve through these three points.
const trail = (s: Sheet, [a, b, c]: readonly [P, P, P]) => {
	const at = (t: number): P => [0, 1].map((i) => (1 - t) ** 2 * a[i]! + 2 * t * (1 - t) * b[i]! + t * t * c[i]!) as unknown as P;
	for (let dash = 0; dash < 6; dash += 1) curve(s, [0, 0.05, 0.1].map((step) => at(dash / 5.6 + step * 0.9)), 1);
};

const s = sheet(52001);
shade(s, [[8, 56.4], [66, 56.4], [70, 53], [72, 55], [68, 59.4], [11, 59.4]]);
const laptop =
	solid(s, roundRect(10, 7, 62, 45, 3), undefined, 1.1) +
	pizza(s, 36, 21.6, 11.4) +
	rimmed(s, roundRect(27, 36.4, 45, 42, 1.6), '#6ea2f5', 0.7) +
	solid(s, [[9.6, 46], [62.4, 46], [68.6, 54.4], [67.4, 56.4], [4.8, 56.4], [3.6, 54.4]], undefined, 1, () => {
		ink(s, [[12, 48.6], [60, 48.6]], 0.5);
		ink(s, [[11, 50.8], [61.4, 50.8]], 0.5);
		curve(s, [[30, 53.6], [42.4, 53.6]], 0.7);
	});
const phones = phone(s, 184, 34, 0.12) + phone(s, 162, 33, -0.07);
const trails = bare(s, () => {
	trail(s, [[68, 26], [74, 15], [83, 21]]);
	trail(s, [[130, 21], [138, 14], [147, 24]]);
});
save('guide-way', drawn(s, WIDE, HIGH, [], trails + laptop + phones));
