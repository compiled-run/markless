// The big idea "the page arrives finished", take 2: a wooden block tower on a table, its blocks, the one behind a pulled block, and the tower fallen.
// Scene units: 140 x 180, blocks 60 x 10, the table top at y 158. Run from website/: node --experimental-strip-types scripts/example-art/idea2-arrive-tower.ts
import { dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const PINE = '#e8c07c';
const END = '#f4d9a2';
const SHADE = '#c99d5c';
const TABLE = '#b98a57';
// Blocks are drawn K times larger than they are shown, so the pen's wobble stays small.
const K = 4;
const L = 60 * K;
const H = 10 * K;

function side(s: Sheet, x: number, y: number, fill: string, grain = true) {
	const face = roundRect(x + 2, y + 2, x + L - 2, y + H - 2, 4);
	dab(s, face, fill);
	loop(s, face, 2.4 * K * 0.55);
	if (!grain) return;
	for (const [a, b, dy] of [[0.08, 0.44, 0.34], [0.52, 0.9, 0.6], [0.2, 0.7, 0.78]] as const)
		draw(s, [[x + L * a, y + H * dy], [x + L * (a + b) * 0.5, y + H * (dy - 0.06)], [x + L * b, y + H * dy]], 0.8 * K * 0.55);
}

function ends(s: Sheet, x: number, y: number, count: number) {
	const w = 18 * K;
	for (let i = 0; i < count; i++) {
		const x0 = x + i * 21 * K;
		const face = roundRect(x0 + 2, y + 2, x0 + w - 2, y + H - 2, 4);
		dab(s, face, END);
		loop(s, face, 2.4 * K * 0.55);
		const [cx, cy] = [x0 + w * (0.3 + 0.2 * i), y + H * 1.1];
		for (const r of [0.35, 0.6, 0.85]) {
			const ring: P[] = Array.from({ length: 9 }, (_, k) => {
				const a = Math.PI * (1.15 + (k / 8) * 0.7);
				return [cx + Math.cos(a) * w * r, cy + Math.sin(a) * H * r * 1.1] as P;
			}).filter(([px, py]) => px > x0 + 4 && px < x0 + w - 4 && py > y + 4);
			if (ring.length > 1) draw(s, ring, 0.7 * K * 0.55);
		}
	}
}

function block(name: string, seed: number, paint: (s: Sheet) => void) {
	const s = sheet(seed);
	const marks = onAccent(s, () => paint(s));
	write(name, finish(s, `0 0 ${L} ${H}`, [], marks));
}

block('blocks-long', 8201, (s) => side(s, 0, 0, PINE));
block('blocks-ends', 8202, (s) => ends(s, 0, 0, 3));
// The middle block, seen once the front one is out: in the shadow of the blocks above.
block('blocks-back', 8204, (s) => {
	side(s, 0, 0, SHADE, false);
	shade(s, [[6, 4], [L - 6, 4], [L - 6, H - 4], [6, H - 4]], -0.9, 2.2 * K * 0.7);
});

// The table: a thick top from x 6 to 134, two legs to the floor at y 176.
{
	const s = sheet(8211);
	const top = roundRect(6, 158, 134, 167, 2);
	const marks = onAccent(s, () => {
		dab(s, top, TABLE);
		loop(s, top, 2.2);
		for (const x of [14, 116]) {
			const leg: P[] = [[x, 167], [x + 10, 167], [x + 9, 176], [x + 1, 176]];
			dab(s, leg, TABLE);
			loop(s, leg, 2);
		}
		draw(s, [[12, 162.5], [70, 161.8], [128, 162.6]], 0.7);
		shade(s, [[8, 164], [132, 164], [132, 166.5], [8, 166.5]], -0.9, 1.8);
	});
	shade(s, [[26, 167.5], [114, 167.5], [114, 171], [26, 171]], -0.9, 2);
	draw(s, [[1, 176], [139, 176]], 2);
	shade(s, [[6, 177], [134, 177], [134, 180], [6, 180]], -0.9, 2.6);
	write('blocks-table', finish(s, '0 0 140 180', [], marks));
}

// The tower fallen: its blocks heaped on the table and a few on the floor, at fixed angles.
{
	const s = sheet(8221);
	const pile: [number, number, number, boolean][] = [
		[64, 152.5, 2, true], [30, 152.5, -2, false], [104, 152.5, 0, false], [52, 143, -9, true], [92, 141, 14, false],
		[24, 142, 22, true], [76, 133, -13, true], [112, 143, 34, true], [44, 132, 6, false], [88, 124, -5, true],
		[62, 121, 18, false], [14, 152.5, 0, false], [124, 152.5, -2, false], [20, 171, 3, true], [120, 171, -4, false],
		[78, 113, -26, false],
	];
	const marks = onAccent(s, () => {
		for (const [cx, cy, deg, long] of pile) {
			const w = long ? 60 : 18;
			const a = (deg * Math.PI) / 180;
			const corner = (u: number, v: number): P => [cx + u * Math.cos(a) - v * Math.sin(a), cy + u * Math.sin(a) + v * Math.cos(a)];
			const face: P[] = [corner(-w / 2, -5), corner(w / 2, -5), corner(w / 2, 5), corner(-w / 2, 5)];
			dab(s, face, long ? PINE : END);
			loop(s, face, 1.5);
			if (long) draw(s, [corner(-w * 0.4, -0.5), corner(w * 0.1, -1.2), corner(w * 0.4, -0.3)], 0.5);
		}
	});
	write('blocks-heap', finish(s, '0 0 140 180', [], marks));
}
