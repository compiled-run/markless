// The compiler page's "a change runs only the piece that shows it" take 2: a lava lamp, its three-way switch, and masking-tape flags that keep a tally.
// Run from website/: node --experimental-strip-types scripts/example-art/compiler2-pieces-lamp.ts
import { arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, frames, part } from './shared-kit.ts';
import { fill, SAND } from './shared-god-kit.ts';

const METAL = '#cfd3d8';
const WAX = '#f2967a';
const WAX_LIGHT = '#f8c2ad';
const GLOW = '#ffd84d';
const CREAM = '#efe6d2';
const CX = 34;

// Scene units: 100 wide, 192 tall; the glass runs from y 34 to 116 and the base from 116 to 170.
const smooth = (stops: [number, number][], y: number) => {
	for (let i = 1; i < stops.length; i++) {
		const [y0, w0] = stops[i - 1]!;
		const [y1, w1] = stops[i]!;
		if (y <= y1) {
			const t = (y - y0) / (y1 - y0);
			return w0 + (w1 - w0) * (0.5 - Math.cos(t * Math.PI) / 2);
		}
	}
	return stops.at(-1)![1];
};
const GLASS: [number, number][] = [[34, 11], [60, 14], [92, 19.5], [102, 20], [110, 19], [116, 17]];
const BASE: [number, number][] = [[116, 17], [140, 21], [162, 27], [168, 29]];
const CAP: [number, number][] = [[12, 6], [22, 8.5], [34, 11.5]];

function body(stops: [number, number][], top: number, bottom: number, inset = 0, cx = CX, step = 2): P[] {
	const left: P[] = [];
	const right: P[] = [];
	for (let y = top; y <= bottom + 0.01; y += step) {
		const half = smooth(stops, y) - inset;
		left.push([cx - half, y]);
		right.push([cx + half, y]);
	}
	return [...left, ...right.reverse()];
}

const GLASS_OUT = body(GLASS, 34, 116);
const GLASS_IN = body(GLASS, 35.5, 115, 1.6);

// The scene: the floor, the cap, the glass with its liquid, and the cord; the base is its own element.
{
	const s = sheet(4100);
	draw(s, [[0, 170.5], [40, 170], [100, 170.6]], 1.4);
	shade(s, [[6, 171], [70, 171], [66, 175], [10, 175]], -0.3, 3);
	const cord: P[] = [[60, 166], [70, 168.5], [86, 169], [101, 168.6]];
	draw(s, cord, 1.6);
	const liquid = `<style>.lq{fill:#f7e4ad;opacity:.6}@media(prefers-color-scheme:dark){.lq{fill:#3d3424;opacity:1}}</style><path class="lq" d="${pathOf(GLASS_IN, true)}"/>`;
	const marks = part(s, () => {
		const side = (sign: number): P[] => Array.from({ length: 12 }, (_, i): P => [CX + sign * smooth(CAP, 12 + i * 2), 12 + i * 2]);
		const cap: P[] = [...arc(CX, 12.4, 6, 4, 180, 360, 12), ...side(1), ...side(-1).reverse()];
		fill(s, cap, METAL);
		loop(s, cap, 1.4);
		draw(s, arc(CX, 29, 11, 1.6, 0, 180, 12), 0.9);
		shade(s, [[CX + 2, 12], [CX + 6, 13], [CX + 11, 33], [CX + 4, 33]], -1.2, 2);
	});
	loop(s, GLASS_OUT, 1.5);
	// Two streaks of light down the glass.
	draw(s, [[CX - 7, 44], [CX - 9.5, 62], [CX - 12.5, 84]], 0.8);
	draw(s, [[CX - 4.5, 50], [CX - 6, 60]], 0.6);
	write('compiler2-lamp-scene', finish(s, '0 0 100 192', [GLASS_IN], liquid + marks));
}

// The base: a metal cone flaring to the floor, a dial face of four dots for the switch; box (0, 112) 72 x 60.
{
	const s = sheet(4200);
	const at = (p: P): P => [p[0], p[1] - 112];
	const marks = part(s, () => {
		const cone = body(BASE, 116, 168).map(at);
		fill(s, cone, METAL);
		shade(s, [[CX + 8, 117], [CX + 17, 117], [CX + 29, 167], [CX + 14, 167]].map(at), -1.1, 2.2);
		loop(s, cone, 1.5);
		const lip: P[] = [[CX - 30.5, 164], [CX + 30.5, 164], [CX + 31, 170], [CX - 31, 170]];
		fill(s, lip.map(at), METAL);
		loop(s, lip.map(at), 1.3);
		draw(s, arc(CX, 120, 17.5, 1.8, 0, 180, 12).map(at), 0.9);
		// The dial face: off is an open ring, then three dots growing to full.
		const angles = [-135, -45, 45, 135];
		angles.forEach((deg, heat) => {
			const a = (deg * Math.PI) / 180;
			const x = CX + Math.sin(a) * 13.2;
			const y = 146 - Math.cos(a) * 13.2;
			const r = 1 + heat * 0.38;
			if (heat === 0) loop(s, ellipse(x, y, 1.4, 1.4, 10).map(at), 0.6);
			else s.ink += pathOf(ellipse(x, y, r, r, 12).map(at), true);
		});
	});
	write('compiler2-lamp-base', finish(s, '0 0 72 60', [], marks));
}

// The switch knob, pointer up; turned in CSS. 24 x 24.
{
	const s = sheet(4300);
	const marks = part(s, () => {
		const rim: P[] = [];
		for (let i = 0; i < 48; i++) {
			const a = (i / 48) * Math.PI * 2;
			const r = i % 2 ? 9.6 : 10.4;
			rim.push([12 + Math.cos(a) * r, 12 + Math.sin(a) * r]);
		}
		fill(s, rim, CREAM);
		loop(s, rim, 1.2);
		loop(s, ellipse(12, 12, 6.6, 6.6, 24), 0.8);
		const pointer: P[] = [[10.8, 3.2], [13.2, 3.2], [13, 11], [11, 11]];
		s.ink += pathOf(pointer, true);
		shade(s, ellipse(14.5, 14.5, 5, 5, 16), -0.8, 1.6);
	});
	write('compiler2-lamp-knob', finish(s, '0 0 24 24', [], marks));
}

// The bulb's light in the glass, off to full: four frames the shape of the glass inside, 40 x 82 each from (16, 34).
write(
	'compiler2-lamp-glow',
	frames(4400, 40, 82, 4, (s, x, heat) => {
		const at = (p: P): P => [p[0] - (CX - 20) + x, p[1] - 34];
		for (let k = 0; k < heat * 2; k++) {
			const keep = 1 - k * 0.1;
			const glow = GLASS_IN.map(([px, py]): P => [CX + (px - CX) * Math.min(1, keep + 0.25), 115 - (115 - py) * keep]);
			s.wash += `<path fill="${GLOW}" opacity=".2" d="${pathOf(glow.map(at), true)}"/>`;
		}
		return '';
	}),
);

/** A soft blob of wax, `w` wide and `h` tall, its highlight on the left. */
function blob(s: Sheet, cx: number, cy: number, w: number, h: number, seed: number) {
	const rnd = seeded(seed);
	const pts: P[] = [];
	for (let i = 0; i < 28; i++) {
		const a = (i / 28) * Math.PI * 2;
		const wob = 1 + Math.sin(a * 3 + rnd() * 6) * 0.05 + (rnd() - 0.5) * 0.03;
		const pinch = Math.sin(a) > 0 ? 1 : 0.9;
		pts.push([cx + Math.cos(a) * (w / 2) * wob * pinch, cy + Math.sin(a) * (h / 2) * wob]);
	}
	fill(s, pts, WAX);
	fill(s, ellipse(cx - w * 0.18, cy - h * 0.18, w * 0.14, h * 0.2, 12), WAX_LIGHT);
	loop(s, pts, 1.2);
}

// The wax, cold: a pool on the floor of the glass. Box 40 x 82, the glass inside from (16, 34).
{
	const s = sheet(4500);
	const marks = part(s, () => {
		const at = (p: P): P => [p[0] - (CX - 20), p[1] - 34];
		const top: P[] = arc(CX, 112, 17.5, 9, 180, 360, 20);
		const pool: P[] = [...top, ...body(GLASS, 112, 115, 1.6).slice(-2), [CX + 16.6, 115], [CX - 16.6, 115]];
		fill(s, pool.map(at), WAX);
		fill(s, ellipse(CX - 6, 107, 4.5, 1.8, 12).map(at), WAX_LIGHT);
		loop(s, top.map(at), 1.2);
		blob(s, 25, 101.5 - 34, 9, 6.5, 4510);
	});
	write('compiler2-lamp-wax-cold', finish(s, '0 0 40 82', [], marks));
}

// The wax, hot: a thinner pool, and three blobs that ride the glass in CSS.
{
	const s = sheet(4600);
	const marks = part(s, () => {
		const at = (p: P): P => [p[0] - (CX - 20), p[1] - 34];
		const top: P[] = arc(CX, 113.5, 17, 4.5, 180, 360, 20);
		fill(s, [...top, [CX + 16.6, 115], [CX - 16.6, 115]].map(at), WAX);
		loop(s, top.map(at), 1.2);
		draw(s, [[CX - 2, 109.5], [CX - 1, 104], [CX + 1, 100]].map(at), 1.1);
	});
	write('compiler2-lamp-wax-hot', finish(s, '0 0 40 82', [], marks));
}
for (const [name, w, h, seed] of [['a', 14, 18, 4710], ['b', 10, 12, 4720], ['c', 8, 8.5, 4730]] as const) {
	const s = sheet(seed);
	const marks = part(s, () => blob(s, w / 2 + 1, h / 2 + 1, w, h, seed));
	write(`compiler2-lamp-blob-${name}`, finish(s, `0 0 ${w + 2} ${h + 2}`, [], marks));
}

// A masking-tape flag holding a tally, wrapped round the part at the left and folded out with a torn end: frame n
// holds n marks in gates of five, and the last frame is twenty and more. 22 frames of 48 x 20.
write(
	'compiler2-lamp-flag',
	frames(4800, 48, 20, 22, (s, x, n) => {
		const rnd = seeded(4900 + n);
		return part(s, () => {
			const torn: P[] = [];
			for (let k = 0; k <= 6; k++) torn.push([x + 46.6 + (k % 2 ? -1.3 : 0.5), 1.5 + k * (17 / 6)]);
			const flag: P[] = [[x + 6, 1.5], ...torn, [x + 6, 18.5]];
			fill(s, flag, SAND);
			loop(s, flag, 1.1);
			const wrap: P[] = [[x + 0.6, 3], [x + 6, 1.5], [x + 6, 18.5], [x + 0.6, 17]];
			fill(s, wrap, '#e3c88a');
			loop(s, wrap, 1.1);
			const count = Math.min(n, 20);
			for (let k = 0; k < count; k++) {
				const gate = Math.floor(k / 5);
				const inGate = k % 5;
				const gx = x + 9 + gate * 8.4;
				const wob = () => (rnd() - 0.5) * 0.5;
				if (inGate < 4) draw(s, [[gx + inGate * 1.9 + wob(), 9.2 + wob()], [gx + inGate * 1.9 + wob(), 17 + wob()]], 1.25);
				else draw(s, [[gx - 1 + wob(), 15.8], [gx + 6.7 + wob(), 10.2]], 1.25);
			}
			if (n === 21) {
				draw(s, [[x + 43.2, 11], [x + 43.2, 15.6]], 1.1);
				draw(s, [[x + 40.9, 13.3], [x + 45.5, 13.3]], 1.1);
			}
		});
	}),
);
