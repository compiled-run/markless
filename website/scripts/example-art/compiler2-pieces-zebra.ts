// The compiler page's "only the line that shows a value runs again" take 1: a zebra, six coats of stripes, and a hay net on a rope.
// Run from website/: node --experimental-strip-types scripts/example-art/compiler2-pieces-zebra.ts
import { arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { clipTo, pathOf, seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, frames, part } from './shared-kit.ts';
import { fill } from './shared-god-kit.ts';

const WHITE = '#f6f1e4';

const WOOD = '#b98a5a';
const HAY = '#e6cf78';
const GRASS = '#9cc77e';
const PINKEAR = '#e9b7a7';
const COATS = 6;

/** A wobbly band from `top` to `bottom` along x = f(t), `w` wide, for one stripe. */
function band(rnd: () => number, x0: number, top: number, bottom: number, w: number, lean: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	const wob = rnd() * 6;
	for (let i = 0; i <= 10; i++) {
		const t = i / 10;
		const y = top + (bottom - top) * t;
		const x = x0 + lean * t + Math.sin(t * 3 + wob) * 1.6;
		const half = (w / 2) * (0.7 + 0.5 * Math.sin(t * Math.PI));
		left.push([x - half, y]);
		right.push([x + half, y]);
	}
	return [...left, ...right.reverse()];
}

/** The same along an axis from a to b, across it `w` wide: for stripes that run round a leg or a neck. */
function across(a: P, b: P, at: number, w: number, reach: number, tilt: number): P[] {
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
	const [nx, ny] = [-uy, ux];
	const c: P = [a[0] + ux * at, a[1] + uy * at];
	const end = (side: number, off: number): P => [c[0] + nx * reach * side + ux * (off + tilt * side), c[1] + ny * reach * side + uy * (off + tilt * side)];
	return [end(-1, -w / 2), end(1, -w / 2), end(1, w / 2), end(-1, w / 2)];
}

const ink = (s: Sheet, poly: P[]) => {
	if (poly.length > 2) s.ink += pathOf(poly, true);
};

// Scene parts in scene units (240 x 150); the body sheet's frames are 160 x 110 placed at (0, 40).
const BODY = ellipse(86, 86, 52, 21, 48);
const LEGS: { top: P; knee: P; foot: P }[] = [
	{ top: [50, 96], knee: [46, 118], foot: [50, 136] },
	{ top: [62, 98], knee: [60, 118], foot: [64, 136] },
	{ top: [116, 98], knee: [118, 118], foot: [117, 136] },
	{ top: [128, 96], knee: [131, 118], foot: [130, 136] },
];
const legPoly = (a: P, b: P, wa: number, wb: number): P[] => {
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
	return [[a[0] + nx * wa, a[1] + ny * wa], [b[0] + nx * wb, b[1] + ny * wb], [b[0] - nx * wb, b[1] - ny * wb], [a[0] - nx * wa, a[1] - ny * wa]];
};

function body(s: Sheet, x: number, coat: number) {
	const rnd = seeded(5100 + coat * 37);
	const at = (p: P): P => [p[0] + x, p[1] - 40];
	return part(s, () => {
		const legs = LEGS.map((leg, i) => {
			const upper = legPoly(leg.top, leg.knee, 4.2, 3.2);
			const lower = legPoly(leg.knee, leg.foot, 3.2, 2.7);
			return { upper, lower, far: i % 2 === 0 };
		});
		// Far legs first, a touch darker, then the near ones over them.
		for (const leg of [...legs.filter((l) => l.far), ...legs.filter((l) => !l.far)]) {
			for (const piece of [leg.upper, leg.lower]) {
				fill(s, piece.map(at), WHITE);
				const top = piece[0]!;
				const bottom = piece[1]!;
				const len = Math.hypot(bottom[0] - top[0], bottom[1] - top[1]);
				for (let t = 2 + rnd() * 3; t < len - 1; t += 4.4 + rnd() * 2.6)
					ink(s, clipTo(across(top, bottom, t, 1 + rnd() * 1.2, 6, (rnd() - 0.5) * 2), piece).map(at));
				loop(s, piece.map(at), 1.1);
			}
			if (leg.far) shade(s, leg.upper.map(at), -0.9, 2.4);
			const foot = leg.lower[1]!;
			const hoof: P[] = [[foot[0] - 3.4, foot[1] - 2], [foot[0] + 3.6, foot[1] - 2], [foot[0] + 4.4, foot[1] + 4], [foot[0] - 3.8, foot[1] + 4]];
			ink(s, hoof.map(at));
		}
		// The tail, with its black tassel.
		const tail: P[] = [[37, 79], [32, 89], [30.5, 105], [27.5, 105], [29, 88], [35, 77]];
		fill(s, tail.map(at), WHITE);
		loop(s, tail.map(at), 0.9);
		const tassel: P[] = [[25, 103], [31, 103], [33, 112], [28.5, 119], [23.5, 112]];
		fill(s, tassel.map(at), '#8a8178');
		loop(s, tassel.map(at), 1);
		fill(s, BODY.map(at), WHITE);
		// Stripes over the barrel: upright at the front, leaning back over the rump.
		const count = 9 + Math.floor(rnd() * 4);
		for (let i = 0; i < count; i++) {
			const cx = 40 + ((i + rnd() * 0.6) * 96) / count;
			const lean = cx < 64 ? -10 - rnd() * 8 : (rnd() - 0.5) * 8;
			const w = 2.6 + rnd() * 3.4;
			ink(s, clipTo(band(rnd, cx, 60, 112, w, lean), BODY).map(at));
			if (rnd() < 0.35) ink(s, clipTo(band(rnd, cx + 3 + rnd() * 2, 92, 112, w * 0.6, lean * 0.5), BODY).map(at));
		}
		loop(s, BODY.map(at), 1.5);
		shade(s, [...arc(86, 86, 50, 19, 20, 160, 14)].map(at), -0.5, 2.6);
	});
}

// The neck and head, in a 100 x 100 frame, turning about (24, 78), the shoulder.
const NECK: P[] = [[4, 94], [42, 100], [66, 36], [48, 20]];
const HEAD: P[] = [[46, 16], [56, 10], [66, 14], [92, 38], [94, 48], [86, 54], [60, 40]];
const MANE: P[] = [[8, 88], [46, 19], [47, 11], [42, 12], [1, 84]];

function neck(s: Sheet, x: number, coat: number) {
	const rnd = seeded(7300 + coat * 41);
	const at = (p: P): P => [p[0] + x, p[1]];
	return part(s, () => {
		// The mane, striped like the coat, standing up along the neck.
		fill(s, MANE.map(at), WHITE);
		for (let t = 4; t < 80; t += 3.6 + rnd() * 2.4) ink(s, clipTo(across([4, 86], [45, 14], t, 1.6 + rnd() * 1.2, 8, 0), MANE).map(at));
		loop(s, MANE.map(at), 1);
		fill(s, NECK.map(at), WHITE);
		for (let t = 6 + rnd() * 5; t < 84; t += 7 + rnd() * 4) ink(s, clipTo(across([24, 96], [57, 28], t, 1.8 + rnd() * 2.6, 24, (rnd() - 0.5) * 8), NECK).map(at));
		loop(s, NECK.map(at), 1.4);
		// The ears, then the head with thin stripes up the face and a dark muzzle.
		for (const [ex, ey] of [[50, 14], [57, 11]] as P[]) {
			const ear: P[] = [[ex - 3, ey + 2], [ex - 2, ey - 9], [ex + 1, ey - 12], [ex + 3, ey - 6], [ex + 3, ey + 2]];
			fill(s, ear.map(at), WHITE);
			fill(s, [[ex - 1, ey], [ex, ey - 8], [ex + 1.6, ey - 5], [ex + 1.6, ey]].map(at), PINKEAR);
			loop(s, ear.map(at), 1);
		}
		fill(s, HEAD.map(at), WHITE);
		for (let t = 6; t < 36; t += 3 + rnd() * 2.2) ink(s, clipTo(across([54, 14], [88, 46], t, 0.9 + rnd() * 1.4, 10, (rnd() - 0.5) * 3), HEAD).map(at));
		ink(s, clipTo([[83, 30], [100, 30], [100, 60], [80, 60]], HEAD).map(at));
		loop(s, HEAD.map(at), 1.4);
		// Eye and nostril stay pale on the dark parts, so they read in both themes.
		fill(s, ellipse(62, 22, 2.6, 2.2, 12).map(at), WHITE);
		ink(s, ellipse(62.4, 22.2, 1.4, 1.4, 10).map(at));
		fill(s, ellipse(90, 42, 1.4, 1, 10).map(at), '#8a8178');
		draw(s, [[84, 50], [91, 49]].map(at), 0.8);
	});
}

write('compiler2-zebra-body', frames(5100, 160, 110, COATS, (s, x, i) => body(s, x, i)));
write('compiler2-zebra-neck', frames(7300, 100, 100, COATS, (s, x, i) => neck(s, x, i)));

// The paddock: the ground, and a tall post whose arm holds the pulley and the rope; scene units 210 x 360 from (15, -210).
{
	const s = sheet(9100);
	draw(s, [[15, 140], [80, 139.5], [160, 140.4], [225, 140]], 1.4);
	shade(s, [[30, 141], [150, 141], [146, 145], [34, 145]], -0.3, 3);
	for (const [gx, gy] of [[22, 140], [148, 140], [176, 140]] as P[])
		for (const k of [-3, 0, 3]) draw(s, [[gx + k, gy], [gx + k * 1.6, gy - 5 - Math.abs(k)]], 0.8);
	const marks = part(s, () => {
		const post: P[] = [[214, -196], [220, -196], [221, 140], [213, 140]];
		fill(s, post, WOOD);
		loop(s, post, 1.3);
		shade(s, [[217, -194], [220, -194], [221, 138], [217, 138]], -1.3, 2);
		const arm: P[] = [[192, -202], [222, -202], [222, -195], [192, -195]];
		fill(s, arm, WOOD);
		loop(s, arm, 1.3);
		draw(s, [[214, -188], [205, -195]], 1.2);
		const wheel = ellipse(205, -190, 4.2, 4.2, 18);
		fill(s, wheel, '#b7bcc2');
		loop(s, wheel, 1);
		draw(s, [[205, -193], [205, -196]], 1);
	});
	draw(s, [[205.8, -186], [205, -100], [205.6, 0], [205, 126]], 1.4);
	draw(s, [[201, 126], [209, 126.4]], 1.1);
	write('compiler2-zebra-paddock', finish(s, '15 -210 210 360', [], marks));
}

// The hay net: a knotted string net round a bundle of hay and grass, tied on the rope; 30 x 34.
{
	const s = sheet(9200);
	const marks = part(s, () => {
		const bag: P[] = [...arc(15, 16, 13, 14, 200, 340, 10), [27, 22], [22, 31], [8, 31], [3, 22]];
		fill(s, bag, HAY);
		for (const [a, b] of [[[4, 18], [-2, 12]], [[6, 26], [-1, 30]], [[24, 24], [31, 28]], [[26, 16], [31, 11]], [[10, 30], [8, 34]], [[20, 30], [22, 34]]] as [P, P][]) draw(s, [a, b], 0.9);
		for (const [a, b] of [[[5, 15], [-1, 19]], [[25, 19], [30, 21]]] as [P, P][]) {
			fill(s, [a, b, [b[0], b[1] + 2], [a[0], a[1] + 2]], GRASS);
			draw(s, [a, b], 0.9);
		}
		loop(s, bag, 1.3);
		for (let k = 0; k < 4; k++) draw(s, [[4 + k * 6, 6 + (k % 2) * 2], [9 + k * 5, 30]], 0.6);
		for (let k = 0; k < 4; k++) draw(s, [[3, 12 + k * 5], [27, 10 + k * 5]], 0.6);
		draw(s, [[15, 0], [15, 4]], 1.6);
		loop(s, ellipse(15, 4.5, 2.6, 1.6, 10), 0.9);
	});
	write('compiler2-zebra-hay', finish(s, '-2 0 34 34', [], marks));
}
