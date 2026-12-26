// The skywriter for Type checking "a wrong type still builds": the hill, the biplane and its propeller, the couple in three moments, Ada's speech bubble.
// Run from website/: node --experimental-strip-types scripts/example-art/types2-builds-sky.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';
import { bubble } from './components-callback3-kit.ts';

const RED = '#f2917f';
const WING = '#f6e7c4';
const SHIRT = '#a9cdea';
const DRESS = '#c9b6e4';
const SKIN = '#f3d2b5';
const HAIR = '#8a5a3c';
const BOX = '#e07a6a';
const GOLD = '#ffd84d';
const GRASS = '#a8d58e';

// The small drawings are planned in small units and inked at K times that size, so the pen keeps its weight.
const K = 2.4;
const k = (pts: P[]): P[] => pts.map(([x, y]): P => [x * K, y * K]);
const kd = (s: Sheet, pts: P[], w?: number) => draw(s, k(pts), w);
const kl = (s: Sheet, pts: P[], w?: number) => loop(s, k(pts), w);
const kw = (s: Sheet, pts: P[], colour: string) => dab(s, k(pts), colour);
const ks = (s: Sheet, pts: P[], angle?: number, gap = 2.6) => shade(s, k(pts), angle, gap);
const kdot = (s: Sheet, x: number, y: number, r = 1.5) => dot(s, x * K, y * K, r * 1.6);
const box = (w: number, h: number) => `0 0 ${w * K} ${h * K}`;

// A limb or strut as a filled band along a line, so it reads on the dark page as well as the light one.
function band(pts: P[], half: number): P[] {
	const side = (sign: number) =>
		pts.map(([x, y], i): P => {
			const [ax, ay] = pts[Math.max(0, i - 1)]!;
			const [bx, by] = pts[Math.min(pts.length - 1, i + 1)]!;
			const len = Math.hypot(bx - ax, by - ay) || 1;
			return [x - ((by - ay) / len) * half * sign, y + ((bx - ax) / len) * half * sign];
		});
	return [...side(1), ...side(-1).reverse()];
}
const limb = (s: Sheet, pts: P[], half: number, colour: string, w = 0.8) => {
	const poly = band(pts, half);
	kw(s, poly, colour);
	kl(s, poly, w);
};
const TROUSERS = '#d9c39a';
const SHOE = '#9a7b62';
const TYRE = '#a39e94';

// The scene is 200 x 160: two small clouds up high, the ground at y 150 rising into a hill on the right.
function scene(): string {
	const s = sheet(7101);
	const cloud = (cx: number, cy: number, k: number) => {
		const puff: P[] = [
			...arc(cx - 7 * k, cy, 6 * k, 4.5 * k, 150, 280, 8),
			...arc(cx + 1 * k, cy - 3 * k, 7 * k, 5.5 * k, 200, 330, 8),
			...arc(cx + 9 * k, cy, 5 * k, 4 * k, 240, 390, 8),
		];
		draw(s, [...puff, [cx - 12 * k, cy + 3 * k]], 1.1);
		draw(s, [[cx - 13 * k, cy + 3.5 * k], [cx + 14 * k, cy + 3.5 * k]], 0.9);
	};
	cloud(160, 18, 1);
	cloud(34, 104, 0.8);
	const hill: P[] = [[80, 150], [92, 143], [102, 137.5], [110, 136], [190, 136], [196, 137], [200, 139]];
	const marks = onAccent(s, () => {
		dab(s, [...hill, [200, 152], [96, 152]], GRASS);
		draw(s, hill, 1.4);
	});
	draw(s, [[2, 150], [82, 150]], 1.5);
	draw(s, [[2, 156], [198, 156]], 0.9);
	shade(s, [[4, 151], [196, 151], [196, 155.5], [4, 155.5]], -0.9, 3.2);
	for (const x of [14, 40, 62]) draw(s, [[x, 150], [x + 1.5, 146], [x + 3, 150]], 0.7);
	return finish(s, '0 0 200 160', [], marks);
}

// The biplane is 48 x 28, flying right: the fuselage, two wings and struts, the tail, wheels, the pilot in goggles. Its propeller is its own drawing.
function plane(): string {
	const s = sheet(7201);
	const body: P[] = [[4, 12.5], [12, 10.2], [34, 9.6], [41, 10.8], [42.6, 13], [42.6, 16.2], [40, 18.2], [30, 18.8], [12, 17.2], [5, 14.8]];
	const top: P[] = roundRect(22, 4.2, 41, 7.2, 1.4);
	const low: P[] = roundRect(22, 18.2, 41, 21, 1.4);
	const fin: P[] = [[3.5, 12.5], [2.5, 4.5], [6.5, 5], [10, 10]];
	const tail: P[] = [[3, 13.8], [11, 13.4], [11, 15.6], [3.5, 15.8]];
	const nose: P[] = [[42.5, 11.6], [45.5, 12.6], [45.5, 16], [43, 16.8]];
	const head = ellipse(16.5, 7.6, 3.1, 3.3, 16);
	const marks = onAccent(s, () => {
		kw(s, top, WING);
		kw(s, low, WING);
		kw(s, body, RED);
		kw(s, fin, RED);
		kw(s, tail, WING);
		kw(s, head, SKIN);
		// The pilot sits behind the wings: goggles up front, a scarf flying back.
		kl(s, head, 1);
		kd(s, [[14, 6.4], [19.4, 6.2]], 0.9);
		kl(s, ellipse(18.2, 6.8, 1.2, 1, 8), 0.7);
		kd(s, [[14.2, 9.8], [9.5, 8.6], [6, 9.8]], 0.9);
		kd(s, [[14.2, 10.3], [9.2, 10.6], [6.6, 12]], 0.7);
		kl(s, body, 1.4);
		kd(s, [[12.5, 10.2], [20.5, 10]], 1.1);
		kl(s, top, 1.2);
		limb(s, [[25.5, 7.2], [25.5, 18.2]], 0.45, WING, 0.6);
		limb(s, [[37.5, 7.2], [37.5, 18.2]], 0.45, WING, 0.6);
		kd(s, [[26, 7.6], [37, 17.8]], 0.5);
		kl(s, fin, 1.1);
		kl(s, tail, 1);
		kl(s, nose, 1.1);
		kd(s, [[39.6, 10.6], [40.4, 14.5], [39.8, 18.4]], 1);
		kl(s, low, 1.2);
		limb(s, [[27.5, 21], [26.5, 24.5]], 0.45, WING, 0.6);
		limb(s, [[35.5, 21], [36.5, 24.5]], 0.45, WING, 0.6);
		for (const x of [26.2, 36.8]) {
			kw(s, ellipse(x, 25.2, 2.2, 2.2, 14), TYRE);
			kl(s, ellipse(x, 25.2, 2.2, 2.2, 14), 1);
			kdot(s, x, 25.2, 0.4);
		}
		ks(s, [[10, 15.5], [36, 16], [42, 16.4], [36, 18.6], [12, 17.8]], -0.9, 2);
		for (const x of [12, 30, 34]) kdot(s, x, 14, 0.45);
	});
	return finish(s, box(48, 28), [], marks);
}

// The propeller seen from the side, 4 x 22: one blade.
function prop(): string {
	const s = sheet(7301);
	const blade: P[] = [[2, 1], [3.2, 4], [2.8, 10], [3.2, 18], [2, 21], [0.8, 18], [1.2, 10], [0.8, 4]];
	const marks = onAccent(s, () => {
		kw(s, blade, '#d9b48c');
		kl(s, blade, 0.7);
	});
	return finish(s, box(4, 22), [], marks);
}

// Sam kneels on the left holding up an open ring box; Ada stands on the right. Each frame is 80 x 56, the ground at y 55.
type Moment = 'waiting' | 'puzzled' | 'yes';

function sam(s: Sheet) {
	const shirt: P[] = [[19, 27.5], [27, 28.5], [29, 34], [26, 41.5], [17, 42], [16.5, 34]];
	const box: P[] = [[34.5, 29.5], [41, 29.5], [41, 34], [34.5, 34]];
	const lid: P[] = [[34.5, 29.5], [41, 29.5], [42, 24.5], [35.5, 24.5]];
	kw(s, shirt, SHIRT);
	kw(s, ellipse(22.5, 20, 6.2, 7, 24), SKIN);
	kw(s, box, BOX);
	kw(s, lid, BOX);
	kl(s, ellipse(22.5, 20, 6.2, 7, 24), 1.2);
	// Short hair, the face turned to Ada.
	kd(s, [[16.5, 19], [17, 14.5], [21, 12.4], [26, 13], [28.6, 16.5]], 1.2);
	ks(s, [[17, 18], [17.5, 14.5], [21, 12.8], [26, 13.4], [28, 16], [22, 15.5]], 0.6, 1.6);
	kdot(s, 25.8, 19.6, 0.75);
	kd(s, [[25.5, 23.6], [27.2, 23]], 0.7);
	kl(s, shirt, 1.3);
	// One knee down, one up.
	limb(s, [[19.5, 41.5], [15, 52.6], [6.5, 53.2]], 2.1, TROUSERS, 1.1);
	limb(s, [[24.5, 40.5], [31, 42], [31.6, 52.8]], 2.1, TROUSERS, 1.1);
	kw(s, ellipse(4.6, 53.4, 2.4, 1.3, 12), SHOE);
	kl(s, ellipse(4.6, 53.4, 2.4, 1.3, 12), 0.9);
	kw(s, ellipse(33.4, 54, 3, 1.2, 12), SHOE);
	kl(s, ellipse(33.4, 54, 3, 1.2, 12), 0.9);
	ks(s, [[19, 42], [25, 41.8], [30, 43], [30, 52], [20, 47]], -0.9, 2.2);
	// Arms out to the box.
	limb(s, [[25, 30], [29.5, 35], [34.2, 32.6]], 1.1, SHIRT, 1);
	kw(s, ellipse(34.4, 32.4, 1.3, 1.2, 10), SKIN);
	kl(s, ellipse(34.4, 32.4, 1.3, 1.2, 10), 0.8);
	kl(s, box, 1);
	kl(s, lid, 1);
	kl(s, ellipse(37.8, 28.5, 2, 1.6, 12), 0.9);
	kw(s, ellipse(37.8, 26.7, 1.1, 0.9, 10), GOLD);
	kl(s, ellipse(37.8, 26.7, 1.1, 0.9, 10), 0.6);
}

function ada(s: Sheet, moment: Moment) {
	const dress: P[] = [[55, 24.5], [65, 24.5], [69, 44], [51, 44]];
	const face = ellipse(60, 14.5, 6.2, 7, 24);
	const hair: P[] = [[53.4, 15], [53, 22], [55, 24.5], [55.5, 12], [58, 8.6], [63, 8.4], [66, 11.5], [65.2, 24], [67, 22], [66.6, 14.5], [64.5, 8.5], [60, 6.6], [55.5, 8]];
	kw(s, hair, HAIR);
	kw(s, dress, DRESS);
	kw(s, face, SKIN);
	kl(s, hair, 1.1);
	kl(s, face, 1.2);
	kd(s, [[55.4, 11.5], [58.5, 9.6], [62, 10.5], [65.2, 13]], 0.9);
	kl(s, dress, 1.3);
	ks(s, [[61, 26], [65, 25], [68.5, 43.5], [62, 43.5]], -0.9, 2.2);
	limb(s, [[57, 43.6], [57, 53.4]], 0.9, SKIN, 0.9);
	limb(s, [[63, 43.6], [63, 53.4]], 0.9, SKIN, 0.9);
	for (const x of [56, 64]) {
		kw(s, ellipse(x, 54, 2, 1.1, 12), BOX);
		kl(s, ellipse(x, 54, 2, 1.1, 12), 0.9);
	}
	if (moment === 'waiting') {
		// Looking up at the sky, hands together.
		kdot(s, 57.6, 12.6, 0.75);
		kdot(s, 62.6, 12.6, 0.75);
		kd(s, arc(60, 18.6, 1.6, 1.2, 20, 160, 6), 0.8);
		limb(s, [[55.6, 26], [56.6, 31.2], [59.4, 32.4]], 0.85, SKIN);
		limb(s, [[64.4, 26], [63.4, 31.2], [60.6, 32.4]], 0.85, SKIN);
	}
	if (moment === 'puzzled') {
		// One brow up, a flat mouth, both hands out: who?
		kdot(s, 57.6, 14, 0.75);
		kdot(s, 62.6, 14, 0.75);
		kd(s, [[56, 11.2], [59, 10.4]], 0.8);
		kd(s, [[61.4, 12], [64, 12.2]], 0.8);
		kd(s, [[58, 19.2], [62.2, 18.8]], 0.9);
		limb(s, [[55.6, 26], [51, 31], [46.6, 28.6]], 0.85, SKIN);
		limb(s, [[64.4, 26], [69, 31], [73.4, 28.6]], 0.85, SKIN);
	}
	if (moment === 'yes') {
		// Eyes shut with joy, a big smile, hands to her cheeks.
		kd(s, arc(57.6, 14, 1.3, 1, 200, 340, 5), 0.8);
		kd(s, arc(62.6, 14, 1.3, 1, 200, 340, 5), 0.8);
		kd(s, arc(60, 16.8, 2.6, 2.6, 20, 160, 8), 1);
		limb(s, [[55.6, 26], [53, 21], [54.4, 17.2]], 0.85, SKIN);
		limb(s, [[64.4, 26], [67, 21], [65.6, 17.2]], 0.85, SKIN);
	}
}

function couple(moment: Moment): string {
	const s = sheet(7401 + ['waiting', 'puzzled', 'yes'].indexOf(moment) * 13);
	const marks = onAccent(s, () => {
		sam(s);
		ada(s, moment);
	});
	return finish(s, box(80, 56), [], marks);
}

// Three frames side by side, picked by background-position.
const frames = (['waiting', 'puzzled', 'yes'] as Moment[]).map((moment, i) =>
	couple(moment).replace(/^<svg[^>]*>/, `<svg x="${i * 80 * K}" width="${80 * K}" height="${56 * K}" viewBox="${box(80, 56)}">`),
);

write('types2-sky-scene', scene());
write('types2-sky-plane', plane());
write('types2-sky-prop', prop());
write('types2-sky-couple', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box(240, 56)}">${frames.join('')}</svg>`);
write('types2-sky-bubble', bubble(7501, 0.7));
