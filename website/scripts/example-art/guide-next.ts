// The two pictures that lead on from the end of the Cloudflare guide.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-next.ts
import { dot, ellipse, finish, sheet } from './pages-run-kit.ts';
import type { Sheet } from './pages-run-kit.ts';
import { arc } from './kit.ts';
import { bare, curve, ink, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const [CREAM, YELLOW, BLUE] = ['#f7ead0', '#ffd45e', '#7fb2e8'];

function scene(name: string, seed: number, paint: (s: Sheet) => string) {
	const s = sheet(seed);
	const marks = paint(s);
	shade(s, [[23, 46.2], [59, 46.2], [57, 48.6], [26, 48.6]]);
	save(name, finish(s, '19 3 44 46', [], marks).replaceAll('stroke-width:.7', 'stroke-width:.4'));
}

// A price tag that says nought.
scene('guide-cf-free', 56101, (s) =>
	bare(s, () => curve(s, [[41, 13], [37, 5.4], [44.6, 3.8], [42.2, 12.4]], 0.7)) +
	solid(s, [[41, 7.6], [54, 17.6], [53.4, 45], [28.6, 45.4], [28, 18]], YELLOW, 0.9, () => {
		curve(s, arc(44.6, 31.6, 5, 7.6, 0, 368, 24), 1.4);
		curve(s, arc(34.4, 28.4, 2.8, 3, 330, 90, 10).toReversed(), 1.1);
		curve(s, arc(34.2, 34.2, 2.8, 3, 270, 510, 10), 1.1);
		ink(s, [[34.4, 22.6], [34.2, 39.6]], 0.8);
	}) +
	solid(s, ellipse(41, 14.4, 1.9, 1.9, 14), CREAM, 0.6));

// A file, and the page it turns into.
scene('guide-cf-pages', 56201, (s) =>
	solid(s, [[22.4, 8], [36, 7.4], [42, 13.4], [42.4, 33.6], [23, 34.2]], CREAM, 0.8, () => {
		ink(s, [[36, 7.6], [36.2, 13.6], [42, 13.6]], 0.6);
		for (const y of [18, 22, 26]) ink(s, [[26, y], [y === 22 ? 34 : 37.4, y]], 0.6);
	}) +
	solid(s, [[33.4, 22], [60.4, 21.4], [60.8, 44.4], [33.8, 45]], CREAM, 0.9, () => {
		ink(s, [[33.6, 27], [60.4, 26.6]], 0.6);
		for (const x of [36.4, 38.9, 41.4]) dot(s, x, 24.5, 0.65);
	}) +
	solid(s, [[37, 30.4], [47, 30.2], [47.2, 41], [37.2, 41.2]], BLUE, 0.55) +
	bare(s, () => { ink(s, [[50, 32], [57.4, 31.8]], 0.7); ink(s, [[50, 36], [56, 35.8]], 0.7); ink(s, [[50, 40], [57, 39.8]], 0.7); }));
