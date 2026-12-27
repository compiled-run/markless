// The dig for "One file for addresses of any length": the ground in section with a slate, one dug layer per sprite, the archaeologist in three poses, the ladder.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-catchall-r6-dig.ts
import { YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, frames, part } from './shared-kit.ts';

// The scene is 200 x 220: the ground at y 56, four layers 36 deep, bedrock from y 200; the pit runs from x 50 to x 150.
const SURFACE = 56;
const BAND = 36;
const PIT = [50, 150] as const;

const OAK = '#c99a66';
const SLATE = '#2f3431';
const SKIN = '#c98e68';
const SHIRT = '#8fc07a';
const TROUSERS = '#b9926a';
const STEEL = '#b9c0c4';

// Each layer's earth, and the shadowed back wall of the pit cut through it, light then dark.
const LAYERS = [
	{ earth: ['#dcc4a2', '#3f342a'], back: ['#a88762', '#251e17'] },
	{ earth: ['#ebcdb9', '#47332c'], back: ['#bf8f74', '#2c201b'] },
	{ earth: ['#d5dcde', '#33393c'], back: ['#9ca7ab', '#1e2326'] },
	{ earth: ['#efe0b8', '#423c26'], back: ['#c4ac70', '#2a2616'] },
	{ earth: ['#bdb8af', '#2c2a27'], back: ['#bdb8af', '#2c2a27'] },
] as const;

const earthStyle = (key: 'earth' | 'back') =>
	'<style>' +
	LAYERS.map((layer, i) => `.${key[0]}${i}{fill:${layer[key][0]}}`).join('') +
	'@media(prefers-color-scheme:dark){' +
	LAYERS.map((layer, i) => `.${key[0]}${i}{fill:${layer[key][1]}}`).join('') +
	'}</style>';

/** Puts the class-filled shapes under everything else in a finished drawing. */
const under = (drawing: string, style: string, fills: string) => drawing.replace(/(<svg[^>]*>)/, `$1${style}${fills}`);
const filled = (cls: string, pts: P[]) => `<path class="${cls}" d="${pathOf(pts, true)}"/>`;
const tint = (s: Sheet, pts: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`);

function ground(): string {
	const s = sheet(42001);
	let fills = '';
	for (let i = 0; i < 5; i++) {
		const top = SURFACE + i * BAND;
		fills += filled(`e${i}`, box(0, top, 200, i === 4 ? 220 : top + BAND));
		if (i > 0) draw(s, [[0, top], [PIT[0], top], [PIT[1], top + 0.3], [200, top]], 1.1);
	}
	draw(s, [[0, SURFACE], [200, SURFACE + 0.4]], 1.7);

	// Topsoil: roots and pebbles.
	for (const x of [8, 28, 160, 176, 194])
		draw(s, [[x, SURFACE + 1], [x + 1.5, SURFACE + 8], [x - 1, SURFACE + 14], [x + 1, SURFACE + 19]], 0.5);
	for (const [x, y] of [[18, 70], [38, 82], [70, 66], [120, 78], [168, 72], [186, 84], [96, 86]] as P[])
		loop(s, ellipse(x, y, 2.2, 1.4, 9), 0.7);

	// The Roman layer: broken tile and mortar.
	for (const [x, y, a] of [[14, 100, 0.2], [42, 112, -0.3], [78, 104, 0.1], [128, 110, -0.2], [170, 98, 0.3], [188, 112, 0]] as const) {
		const c = Math.cos(a);
		const n = Math.sin(a);
		loop(s, [[x, y], [x + 7 * c, y + 7 * n], [x + 7 * c - 2 * n, y + 7 * n + 2.5], [x - 2 * n, y + 2.5]], 0.8);
	}
	for (const [x, y] of [[26, 94], [62, 116], [100, 96], [150, 104], [180, 116]] as P[]) dot(s, x, y, 0.6);

	// The ice-age clay: fine layering.
	for (let k = 0; k < 9; k++) {
		const x = 6 + ((k * 47) % 180);
		const y = SURFACE + 2 * BAND + 6 + ((k * 13) % 26);
		draw(s, [[x, y], [x + 12, y + 0.4]], 0.5);
	}

	// Sandstone: cross-bedding.
	for (const x of [10, 60, 110, 160]) {
		const y = SURFACE + 3 * BAND + 8;
		for (const d of [0, 6, 12]) draw(s, [[x + d, y + 18], [x + d + 14, y + 4]], 0.45);
	}

	// Bedrock: cracked and hatched.
	shade(s, box(0, 201, 200, 220), -0.7, 3);
	for (const x of [30, 92, 140, 178]) draw(s, [[x, 200], [x + 3, 207], [x - 1, 213], [x + 2, 220]], 0.8);

	// Grass on the ground either side of the pit.
	for (const x of [4, 12, 22, 34, 42, 158, 166, 174, 190, 197])
		for (const [dx, dy] of [[-1.6, -4.5], [0, -6], [1.8, -4]] as P[]) draw(s, [[x, SURFACE], [x + dx, SURFACE + dy]], 0.7);

	// The slate on two stakes, for the photographs.
	const marks = part(s, () => {
		for (const x of [20, 180]) {
			const stake: P[] = [[x - 2, 38], [x + 2, 38], [x + 2, SURFACE + 2], [x, SURFACE + 5], [x - 2, SURFACE + 2]];
			tint(s, stake, OAK);
			loop(s, stake, 1);
		}
		const frame = roundRect(8, 4, 192, 40, 2.5);
		s.wash += `<path fill="${OAK}" fill-rule="evenodd" d="${pathOf(frame, true)}${pathOf(box(11.5, 7.5, 188.5, 36.5), true)}"/>`;
		tint(s, box(11.5, 7.5, 188.5, 36.5), SLATE);
		loop(s, frame, 1.3);
		loop(s, box(11.5, 7.5, 188.5, 36.5), 0.9);
		for (const [x, y] of [[10, 6], [190, 6], [10, 38], [190, 38]] as P[]) dot(s, x, y, 0.6);
	});
	return under(finish(s, '0 0 200 220', [], marks), earthStyle('earth'), fills);
}

/** One layer dug out, 100 x 36: its shadowed back wall, the walls either side, the floor, and what it held. */
function slices(): string {
	const s = sheet(42101);
	let fills = '';
	let marks = '';
	const finds = [can, amphora, mammoth, skull];
	for (let i = 0; i < 4; i++) {
		const x = i * 100;
		fills += filled(`e${i}`, box(x, 0, x + 100, 36));
		fills += filled(`b${i}`, [[x + 4, 0], [x + 96, 0], [x + 93, 33], [x + 7, 33]]);
		draw(s, [[x + 4, 0], [x + 7, 33], [x + 93, 33], [x + 96, 0]], 0.8);
		draw(s, [[x + 0.6, 0], [x + 0.6, 36]], 1.3);
		draw(s, [[x + 99.4, 0], [x + 99.4, 36]], 1.3);
		draw(s, [[x + 1, 35.4], [x + 99, 35.6]], 1.4);
		shade(s, [[x + 5, 1], [x + 95, 1], [x + 95, 10], [x + 5, 7]], -0.9, 3.4);
		shade(s, [[x + 8, 18], [x + 14, 18], [x + 15, 32], [x + 9, 32]], -0.9, 2.6);
		for (const [dx, dy] of [[30, 12], [52, 24], [24, 26], [88, 22]] as P[]) dot(s, x + dx, dy, 0.5);
		marks += part(s, () => finds[i]?.(s, x));
	}
	return under(finish(s, '0 0 400 36', [], marks), earthStyle('back') + earthStyle('earth'), fills);
}

/** `pts` turned by `deg` degrees about (cx, cy). */
const turn = (pts: P[], cx: number, cy: number, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	return pts.map(([px, py]) => [cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a)] as P);
};

// A drinks can, dropped last summer, its ring pull still on.
function can(s: Sheet, x: number) {
	const cx = x + 76;
	const cy = 22;
	const t = (pts: P[]) => turn(pts, cx, cy, -14);
	const body = t(box(cx - 15, cy - 7, cx + 13, cy + 7));
	tint(s, body, '#7fb0d8');
	loop(s, body, 1.2);
	const lid = t(ellipse(cx + 13, cy, 2.6, 7, 14));
	tint(s, lid, '#d9dee0');
	loop(s, lid, 1);
	loop(s, t(ellipse(cx + 13.6, cy - 3, 1.1, 1.8, 8)), 0.7);
	draw(s, t([[cx - 9, cy - 7], [cx - 9, cy + 7]]), 0.7);
	tint(s, t(box(cx - 6, cy - 3.5, cx + 7, cy + 3.5)), '#fbf3e2');
	loop(s, t(box(cx - 6, cy - 3.5, cx + 7, cy + 3.5)), 0.7);
	draw(s, t([[cx + 2, cy - 7], [cx, cy - 4], [cx + 3, cy - 2]]), 0.6);
}

// An amphora, standing a little askew: pointed foot, round belly, two handles at the neck.
function amphora(s: Sheet, x: number) {
	const cx = x + 78;
	const t = (pts: P[]) => turn(pts, cx, 20, 12);
	const pot = t([[cx - 3.6, 4], [cx + 3.6, 4], [cx + 3, 6], [cx + 3, 10], [cx + 8, 13], [cx + 10, 19], [cx + 8, 26], [cx + 3, 31], [cx, 35], [cx - 3, 31], [cx - 8, 26], [cx - 10, 19], [cx - 8, 13], [cx - 3, 10], [cx - 3, 6]]);
	tint(s, pot, '#d98b5f');
	loop(s, pot, 1.3);
	for (const side of [-1, 1]) draw(s, t([[cx + side * 3, 7], [cx + side * 7.5, 6.5], [cx + side * 8, 12.6]]), 1.1);
	draw(s, t([[cx - 3.2, 6.2], [cx + 3.2, 6.2]]), 0.7);
	draw(s, t([[cx - 9, 17], [cx + 9, 17]]), 0.6);
	draw(s, t([[cx - 9, 21], [cx + 9, 21]]), 0.6);
	shade(s, t([[cx + 4, 14], [cx + 9, 18], [cx + 8, 25], [cx + 3, 29]]), -0.9, 1.5);
	draw(s, t([[cx - 5, 24], [cx - 2, 27], [cx - 4, 30]]), 0.6);
}

// A mammoth's tusk, long and curling, its root broken off.
function mammoth(s: Sheet, x: number) {
	const outer = arc(x + 80, 36, 22, 30, 180, 300, 18);
	const inner = arc(x + 80, 36, 16, 22.5, 296, 182, 18);
	const tusk: P[] = [...outer, ...inner];
	tint(s, tusk, '#f6efdc');
	loop(s, tusk, 1.3);
	for (const t of [200, 222, 246, 270]) {
		const a = (t * Math.PI) / 180;
		draw(s, [[x + 80 + Math.cos(a) * 16.5, 36 + Math.sin(a) * 23], [x + 80 + Math.cos(a) * 21.5, 36 + Math.sin(a) * 29.4]], 0.6);
	}
	draw(s, [[x + 58, 33], [x + 61, 31.5], [x + 60, 34], [x + 64, 33]], 0.8);
	shade(s, arc(x + 80, 36, 21, 28, 190, 230, 6).concat(arc(x + 80, 36, 17, 23.5, 230, 190, 6)), -0.9, 1.5);
}

// A big meat-eater's skull, jaws shut, teeth showing.
function skull(s: Sheet, x: number) {
	const head: P[] = [[x + 57, 23], [x + 60, 15], [x + 68, 10], [x + 82, 6], [x + 93, 9], [x + 98, 16], [x + 98, 26], [x + 92, 31], [x + 60, 30]];
	tint(s, head, '#efe3c4');
	loop(s, head, 1.3);
	loop(s, ellipse(x + 87, 14, 4.4, 3.8, 14), 1.1);
	shade(s, ellipse(x + 87, 14, 3.6, 3, 10), -0.9, 1.1);
	loop(s, ellipse(x + 64, 17, 2.6, 1.8, 10), 0.9);
	loop(s, ellipse(x + 77, 18, 3.4, 2.6, 10), 0.9);
	draw(s, [[x + 59, 24], [x + 97, 25]], 0.9);
	for (let k = 0; k < 9; k++) {
		const tx = x + 61 + k * 3.8;
		draw(s, [[tx, 24.2], [tx + 1.2, 28], [tx + 2.4, 24.4]], 0.7);
	}
	shade(s, [[x + 92, 9], [x + 98, 16], [x + 98, 24], [x + 93, 22]], -0.9, 1.8);
}

/** The archaeologist, 30 x 46 a frame, the floor at y 40: standing with the spade, pushing it in, climbing, and jarred by bedrock. */
function digger(): string {
	return frames(42201, 30, 46, 4, (s, x, i) =>
		part(s, () => {
			if (i === 2) climber(s, x);
			else standing(s, x, i === 1, i === 3);
		}),
	);
}

function hat(s: Sheet, cx: number, cy: number) {
	const brim = ellipse(cx, cy + 1.6, 7.8, 1.9, 16);
	const crown: P[] = [[cx - 4, cy + 1], [cx - 3.4, cy - 3.6], [cx + 3.4, cy - 3.6], [cx + 4, cy + 1]];
	tint(s, brim, YELLOW);
	tint(s, crown, YELLOW);
	loop(s, crown, 1);
	loop(s, brim, 1);
	draw(s, [[cx - 4, cy - 0.4], [cx + 4, cy - 0.4]], 0.6);
}

function standing(s: Sheet, x: number, pushing: boolean, jarred = false) {
	const lean = pushing ? 1.4 : 0;
	const legs: P[] = pushing
		? [[x + 8, 40], [x + 9, 29], [x + 15, 29], [x + 19, 33], [x + 21, 33], [x + 21, 35], [x + 16, 35], [x + 13, 32], [x + 11, 40]]
		: [[x + 8, 40], [x + 9, 29], [x + 16, 29], [x + 16, 40], [x + 13, 40], [x + 12.5, 33], [x + 11.5, 40]];
	tint(s, legs, TROUSERS);
	loop(s, legs, 1);
	for (const bx of pushing ? [9.5] : [9.5, 14.5]) loop(s, roundRect(x + bx - 2.5, 38.4, x + bx + 2.8, 41, 0.8), 0.9);
	if (pushing) loop(s, roundRect(x + 19, 33, x + 23.5, 35.6, 0.8), 0.9);

	const shirt: P[] = [[x + 8 + lean, 29.5], [x + 7.5 + lean, 18.5], [x + 10 + lean, 16], [x + 15 + lean, 16], [x + 17 + lean, 18.5], [x + 16.5 + lean, 29.5]];
	tint(s, shirt, SHIRT);
	loop(s, shirt, 1);
	draw(s, [[x + 12.2 + lean, 17], [x + 12.4 + lean, 23]], 0.5);

	const face = ellipse(x + 12.5 + lean, 11.5, 3.6, 4, 14);
	tint(s, face, SKIN);
	loop(s, face, 1);
	if (jarred) {
		loop(s, ellipse(x + 14, 11, 0.9, 1.1, 8), 0.5);
		loop(s, ellipse(x + 14.4, 14, 0.8, 0.7, 8), 0.5);
	} else {
		dot(s, x + 13.8 + lean, 11, 0.45);
		draw(s, [[x + 13.2 + lean, 13.8], [x + 14.6 + lean, 13.6]], 0.5);
	}
	hat(s, x + 12.4 + lean, jarred ? 4.6 : 7.6);

	// The spade, gripped at the handle and the shaft.
	const sink = pushing ? 5 : jarred ? -2 : 0;
	const shaftX = x + 23;
	draw(s, [[shaftX, 13 + sink], [shaftX + 0.3, 33 + sink]], 1.5);
	draw(s, [[shaftX - 2.2, 13 + sink], [shaftX + 2.2, 13 + sink]], 1.5);
	const blade: P[] = [[shaftX - 3.4, 33 + sink], [shaftX + 3.8, 33 + sink], [shaftX + 3.4, 39.5 + sink], [shaftX + 0.2, 41.5 + sink], [shaftX - 3, 39.5 + sink]];
	tint(s, blade, STEEL);
	loop(s, blade, 1);
	for (const [from, to] of [[[x + 15 + lean, 18], [shaftX - 0.8, 14.5 + sink]], [[x + 15.5 + lean, 22], [shaftX - 0.8, 24 + sink]]] as [P, P][]) {
		draw(s, [from, to], 1.6);
		dot(s, to[0], to[1], 1.1);
	}
	if (jarred) {
		const spark: P[] = Array.from({ length: 10 }, (_, k) => {
			const a = (k * Math.PI) / 5 - Math.PI / 2;
			const r = k % 2 ? 1.8 : 4.4;
			return [shaftX + 1 + Math.cos(a) * r, 41.5 + Math.sin(a) * r] as P;
		});
		tint(s, spark, YELLOW);
		loop(s, spark, 0.8);
		for (const side of [-1, 1]) {
			draw(s, [[shaftX + side * 3.4, 15], [shaftX + side * 4.6, 18], [shaftX + side * 3.4, 21]], 0.6);
			draw(s, [[x + 12.4 + side * 7, 3], [x + 12.4 + side * 8.6, 1]], 0.6);
		}
	}
}

function climber(s: Sheet, x: number) {
	const legs: P[] = [[x + 13, 40], [x + 12, 29], [x + 18, 29], [x + 21, 33], [x + 19, 35], [x + 16, 32], [x + 16, 40]];
	tint(s, legs, TROUSERS);
	loop(s, legs, 1);
	loop(s, roundRect(x + 11.5, 38.4, x + 16.8, 41, 0.8), 0.9);
	loop(s, roundRect(x + 17.6, 33.6, x + 22.6, 36.2, 0.8), 0.9);

	// The spade slung across her back.
	draw(s, [[x + 22, 12], [x + 13, 34]], 1.3);
	const blade: P[] = [[x + 22, 7], [x + 26, 9], [x + 24.5, 14], [x + 20.5, 12.5]];
	tint(s, blade, STEEL);
	loop(s, blade, 0.9);

	const shirt: P[] = [[x + 11.5, 29.5], [x + 11, 18.5], [x + 13.5, 16], [x + 18, 16], [x + 20, 18.5], [x + 19.5, 29.5]];
	tint(s, shirt, SHIRT);
	loop(s, shirt, 1);
	const face = ellipse(x + 15, 11.5, 3.6, 4, 14);
	tint(s, face, SKIN);
	loop(s, face, 1);
	dot(s, x + 13.4, 11, 0.45);
	hat(s, x + 15, 7.6);
	for (const [from, to] of [[[x + 12, 18], [x + 7, 9]], [[x + 19, 19], [x + 9, 20]]] as [P, P][]) {
		draw(s, [from, to], 1.6);
		dot(s, to[0], to[1], 1.1);
	}
}

// The ladder, 20 x 160, its top above the ground; the pit's floor cuts it off at the right length.
function ladder(): string {
	const s = sheet(42301);
	const marks = part(s, () => {
		for (const x of [3, 17]) {
			const rail: P[] = [[x - 1.6, 2], [x, 0.4], [x + 1.6, 2], [x + 1.6, 160], [x - 1.6, 160]];
			tint(s, rail, OAK);
			loop(s, rail, 1);
		}
		for (let y = 8; y < 160; y += 9) {
			const rung = box(4.6, y, 15.4, y + 2);
			tint(s, rung, OAK);
			loop(s, rung, 0.8);
		}
	});
	return finish(s, '0 0 20 160', [], marks);
}

write('catchall4-ground', ground());
write('catchall4-slices', slices());
write('catchall4-digger', digger());
write('catchall4-ladder', ladder());
