// Three sarcophagi for Links "your function can change the page": the tomb hall, the stone lids (shut and tipped off), what lies under them, the risen mummy, a torch flame, the desert outside the door, the explorer and the mummy outside.
// Run from website/: node --experimental-strip-types scripts/example-art/links-navigate-r6-tomb.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { DARK, box, finish, onAccent } from './computed-chain-kit.ts';

const STONE = '#e6d4ad';
const LID = '#eedfbe';
const PIT = '#4a3f33';
const ORANGE = '#f4a259';

const WRAP = '#f1e8d2';
const KHAKI = '#d8c48e';
const SKIN = '#d9a07a';
const HAIR = '#3a322b';
const SACK = '#d9b27c';
const SAND = '#f0dfb4';
const GLOW = '#ffe9a6';

const band = (limb: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${limb.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;
const limb = (points: P[], w: number, colour: string) => band(points, w + 2, DARK) + band(points, w, colour);
const shift = (points: P[], dx: number, dy = 0): P[] => points.map(([x, y]) => [x + dx, y + dy]);

// Sarcophagus centres; each rim runs from y 72 (far) to 186 (near), the front face to 218.
const CENTRES = [36, 100, 164];

// The hall, 200 x 280: a stone wall to y 64, two torches between the sarcophagi, and the three boxes with their dark insides.
function hall(): string {
	const s = sheet(7101);
	const marks: string[] = [];
	draw(s, [[0, 64], [200, 64.5]], 1.8);
	draw(s, [[0, 67], [200, 67]], 0.6);
	// A few courses of wall blocks, left open.
	for (const [y, joints] of [[21, [22, 58, 96, 140, 178]], [43, [8, 40, 78, 118, 158, 192]]] as const) {
		draw(s, [[0, y], [200, y + 0.4]], 0.6);
		for (const x of joints) draw(s, [[x, y - 20], [x + 0.4, y]], 0.5);
	}
	for (const x of [30, 120, 170]) draw(s, [[x, 44], [x, 63]], 0.5);
	// The torches: a stick in a ring on the wall, flame drawn separately above.
	for (const x of [68, 132]) {
		const stick: P[] = [[x - 3.4, 28], [x + 3.4, 28], [x + 1.8, 52], [x - 1.8, 52]];
		const cup: P[] = [[x - 6, 23], [x + 6, 23], [x + 4, 30], [x - 4, 30]];
		dab(s, stick, SACK);
		marks.push(onAccent(s, () => {
			loop(s, stick, 1);
			draw(s, [[x - 2.6, 37], [x + 2.6, 37]], 0.6);
			draw(s, [[x - 2.2, 45], [x + 2.2, 45]], 0.6);
		}));
		loop(s, cup, 1.2);
		shade(s, cup, -0.9, 1.4);
		draw(s, [[x - 7, 42], [x + 7, 42]], 1.4);
		dot(s, x - 7, 42, 1.1);
		dot(s, x + 7, 42, 1.1);
	}
	for (const cx of CENTRES) {
		const rim: P[] = [[cx - 22, 72], [cx + 22, 72], [cx + 25, 186], [cx - 25, 186]];
		const pit: P[] = [[cx - 17.5, 76], [cx + 17.5, 76], [cx + 20.5, 182], [cx - 20.5, 182]];
		const front = box(cx - 25, 186, cx + 25, 218);
		dab(s, rim, STONE);
		dab(s, front, STONE);
		dab(s, pit, PIT);
		marks.push(onAccent(s, () => {
			loop(s, rim, 1.4);
			loop(s, front, 1.5);
			draw(s, [[cx - 25, 192], [cx + 25, 192]], 0.7);
			draw(s, [[cx - 25, 212], [cx + 25, 212]], 0.7);
			// A carved band: discs and reeds.
			for (const dx of [-17, -5, 7, 19]) loop(s, ellipse(cx + dx - 1, 202, 2.8, 2.8, 12), 0.7);
			for (const dx of [-11, 1, 13]) {
				draw(s, [[cx + dx - 1, 196.5], [cx + dx - 1, 207.5]], 0.6);
				draw(s, [[cx + dx + 1, 196.5], [cx + dx + 1, 207.5]], 0.6);
			}
			shade(s, [[cx + 15, 186.5], [cx + 24.5, 186.5], [cx + 24.5, 217.5], [cx + 15, 217.5]], -0.9, 2);
			draw(s, [[cx - 20, 200], [cx - 23, 206], [cx - 21, 212]], 0.5);
		}));
		loop(s, pit, 0.8);
		shade(s, [[cx - 27, 218], [cx + 27, 218], [cx + 31, 223], [cx - 31, 223]], -0.25, 1.4);
	}
	// Grit on the floor.
	for (const [x, y] of [[6, 86], [190, 80], [70, 120], [130, 140], [68, 200], [132, 236], [10, 250], [186, 262], [100, 266], [64, 248], [30, 274], [160, 274]] as P[]) loop(s, ellipse(x, y, 1.4, 0.9, 8), 0.6);
	for (const [x, y] of [[66, 92], [134, 112], [8, 150], [192, 180], [100, 240], [20, 236], [180, 240]] as P[]) draw(s, arc(x, y, 6, 1.4, 200, 340, 6), 0.55);
	return finish(s, '0 0 200 280', [], marks.join(''));
}

// A lid in a 56 x 128 cell. Shut: lying on the rim with its foot edge showing. Tipped: slid 80 units off the foot end, leaning on the front with its face end up on the rim.
function lid(s: Sheet, ox: number, tipped: boolean): string {
	const at = (x: number, y: number): P => [ox + x, y];
	const top: P[] = tipped
		? [at(2, 38), at(54, 38), at(55.5, 118), at(0.5, 118)]
		: [at(5, 4), at(51, 4), at(54, 118), at(2, 118)];
	const edge: P[] = tipped
		? [at(0.5, 118), at(55.5, 118), at(55.5, 125), at(0.5, 125)]
		: [at(2, 118), at(54, 118), at(54, 125), at(2, 125)];
	// The carving runs down the lid: head, crossed arms, a column of signs.
	const y = (k: number) => (tipped ? 38 + k * 80 : 4 + k * 114);
	const half = (k: number) => (tipped ? 26 + k * 1.5 : 23 + k * 3);
	dab(s, top, LID);
	dab(s, edge, STONE);
	return onAccent(s, () => {
		loop(s, top, 1.5);
		loop(s, edge, 1.3);
		shade(s, edge, -0.3, 1.5);
		const inset = (k: number, d: number): P[] => [at(28 - half(k) + d, y(k)), at(28 + half(k) - d, y(k))];
		draw(s, [inset(0.04, 3)[0], inset(0.96, 3)[0]], 0.6);
		draw(s, [inset(0.04, 3)[1], inset(0.96, 3)[1]], 0.6);
		const hood: P[] = [at(19, y(0.07)), at(37, y(0.07)), at(41, y(0.3)), at(15, y(0.3))];
		loop(s, hood, 1.1);
		for (const k of [0.13, 0.19, 0.25]) {
			draw(s, [at(16.5, y(k)), at(20.5, y(k))], 0.6);
			draw(s, [at(35.5, y(k)), at(39.5, y(k))], 0.6);
		}
		const face = ellipse(ox + 28, (y(0.09) + y(0.29)) / 2, 6.4, (y(0.29) - y(0.09)) / 2, 18);
		loop(s, face, 1);
		const fy = (y(0.09) + y(0.29)) / 2;
		draw(s, [at(24, fy - 1.5), at(26.6, fy - 1.5)], 0.8);
		draw(s, [at(29.4, fy - 1.5), at(32, fy - 1.5)], 0.8);
		draw(s, [at(27.6, fy), at(27.2, fy + 2.4), at(28.6, fy + 2.4)], 0.6);
		draw(s, [at(26.2, fy + 4.4), at(29.8, fy + 4.4)], 0.7);
		// Forearms folded across the chest, one over the other.
		const lower: P[] = [at(13, y(0.425)), at(41, y(0.455)), at(41, y(0.48)), at(13, y(0.45))];
		const upper: P[] = [at(15, y(0.39)), at(43, y(0.36)), at(43, y(0.385)), at(15, y(0.415))];
		loop(s, lower, 1);
		loop(s, upper, 1);
		for (const [x, k] of [[43, 0.372], [41, 0.467], [13, 0.437], [15, 0.402]] as const) loop(s, ellipse(ox + x, y(k), 2.2, 1.8, 10), 0.8);
		const column: P[] = [at(23, y(0.55)), at(33, y(0.55)), at(33.5, y(0.95)), at(22.5, y(0.95))];
		loop(s, column, 0.8);
		const row = (k: number) => y(0.55 + k * 0.4);
		loop(s, ellipse(ox + 28, row(0.12), 2.2, 1.6, 10), 0.7);
		draw(s, [at(24.6, row(0.32)), at(26.2, row(0.28)), at(27.8, row(0.34)), at(29.4, row(0.28)), at(31, row(0.32))], 0.6);
		draw(s, [at(28, row(0.45)), at(28, row(0.62))], 0.7);
		draw(s, [at(25.6, row(0.5)), at(30.4, row(0.5))], 0.6);
		dot(s, ox + 26, row(0.78), 0.8);
		dot(s, ox + 30, row(0.78), 0.8);
		draw(s, [at(25, row(0.9)), at(31, row(0.9))], 0.6);
		shade(s, [at(44, y(0.05)), at(28 + half(0.05) - 1, y(0.05)), at(28 + half(0.95) - 1, y(0.95)), at(46, y(0.95))], -0.9, 2.2);
		if (tipped) draw(s, [at(8, 46), at(12, 54), at(10, 62)], 0.6);
	});
}

function lids(): string {
	const s = sheet(7201);
	return finish(s, '0 0 112 128', [], lid(s, 0, false) + lid(s, 56, true));
}

// The gold under a lid, 42 x 106, the far end up: coins, a cup, a crown, a pink stone.
function gold(): string {
	const s = sheet(7301);
	const marks: string[] = [];
	// Gold: a heap of coins, a cup, a crown, a pink stone on a chain.
	const glow: P[] = [[4, 6], [38, 6], [40, 102], [2, 102]];
	dab(s, glow, GLOW);
	const coins: [number, number][] = [];
	for (let row = 0; row < 11; row++)
		for (let i = 0; i < 4; i++) {
			const x = 8 + i * 8.6 + (row % 2) * 4 + Math.sin(row * 3 + i) * 1.2;
			const y = 98 - row * 8.4 + Math.cos(row + i * 2) * 1.2;
			if (x < 37 && y > 10) coins.push([x, y]);
		}
	const crown: P[] = [[19, 46], [21, 37], [25, 43], [28, 34], [31, 43], [35, 37], [37, 46]];
	const cup: P[] = [[5, 60], [15, 60], [13.5, 68], [11, 70], [11, 76], [14, 78], [6, 78], [9, 76], [9, 70], [6.5, 68]];
	const gem = ellipse(29, 74, 3.2, 3.8, 12);
	marks.push(onAccent(s, () => {
		for (const [x, y] of coins) {
			const coin = ellipse(x, y, 4.2, 2.3, 16);
			dab(s, coin, YELLOW);
			draw(s, [...coin, coin[0]!], 0.8);
			draw(s, arc(x, y + 0.6, 2.4, 1.1, 200, 340, 6), 0.5);
		}
		dab(s, crown, YELLOW);
		loop(s, crown, 1);
		for (const x of [23, 28, 33]) dot(s, x, 44, 0.9);
		dab(s, cup, YELLOW);
		loop(s, cup, 1);
		draw(s, [[6, 62.5], [14.5, 62.5]], 0.6);
		draw(s, arc(29, 64, 7, 8, 200, 340, 10), 0.7);
		dab(s, gem, PINK);
		loop(s, gem, 0.9);
		// Glints.
		for (const [x, y] of [[12, 24], [33, 62], [8, 48], [30, 88]] as P[]) {
			draw(s, [[x - 2.6, y], [x + 2.6, y]], 0.6);
			draw(s, [[x, y - 2.6], [x, y + 2.6]], 0.6);
		}
	}));
	return finish(s, '0 0 42 106', [], marks.join(''));
}

// The mummy's legs in the same 42 x 106 box, hips at y 72, feet up at the near end.
function legs(): string {
	const s = sheet(7351);
	const marks: string[] = [];
	const ox = 0;
	const dy = 34;
	const legs = [shift([[13, 46], [20, 46], [19, 64], [13.5, 64]], ox, dy), shift([[22, 46], [29, 46], [28.5, 64], [23, 64]], ox, dy)];
	const feet = [ellipse(ox + 16.2, 65.5 + dy, 4, 4.2, 14), ellipse(ox + 25.8, 65.5 + dy, 4, 4.2, 14)];
	const hips: P[] = shift([[10.5, 40], [31.5, 40], [30, 49], [12, 49]], ox, dy);
	dab(s, hips, WRAP);
	for (const leg of legs) dab(s, leg, WRAP);
	for (const foot of feet) dab(s, foot, WRAP);
	marks.push(onAccent(s, () => {
		loop(s, hips, 1);
		for (const leg of legs) loop(s, leg, 1);
		for (const foot of feet) loop(s, foot, 1);
		for (let k = 0; k < 4; k++) {
			draw(s, [[ox + 13.5, 49 + dy + k * 4], [ox + 19.5, 51 + dy + k * 4]], 0.5);
			draw(s, [[ox + 22.5, 51 + dy + k * 4], [ox + 28.5, 49 + dy + k * 4]], 0.5);
		}
		draw(s, [[ox + 11, 44 + dy], [ox + 31, 42 + dy]], 0.5);
		draw(s, [[ox + 14, 63 + dy], [ox + 18, 66 + dy]], 0.5);
		draw(s, [[ox + 24, 66 + dy], [ox + 28, 63 + dy]], 0.5);
		shade(s, [[ox + 4, 66 + dy], [ox + 38, 66 + dy], [ox + 38, 71 + dy], [ox + 4, 71 + dy]], -0.3, 1.4);
	}));
	return finish(s, '0 0 42 106', [], marks.join(''));
}

// The mummy sitting up, 50 x 96, hips on the bottom edge: wrapped head, two lit eyes, hands up.
function riser(): string {
	const s = sheet(7401);
	const head = ellipse(25, 19, 10, 11, 24);
	const body: P[] = [[12, 34], [38, 34], [36, 96], [14, 96]];
	const arms: P[][] = [[[14, 38], [5, 50], [4, 28]], [[36, 38], [45, 50], [46, 28]]];
	const hands = [ellipse(4, 23, 4, 5, 12), ellipse(46, 23, 4, 5, 12)];
	const slit: P[] = [[16, 15.5], [34, 15.5], [34, 21.5], [16, 21.5]];
	const tail: P[] = [[34, 11], [42, 8], [47, 12], [44, 14], [39, 13], [34, 15]];
	const out = arms.map((arm) => limb(arm, 7, WRAP)).join('');
	dab(s, body, WRAP);
	for (const hand of hands) dab(s, hand, WRAP);
	dab(s, head, WRAP);
	dab(s, tail, WRAP);
	dab(s, slit, PIT);
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		loop(s, head, 1.2);
		for (const hand of hands) loop(s, hand, 1);
		loop(s, tail, 0.8);
		for (let k = 0; k < 9; k++) draw(s, [[12.5 + k * 0.2, 40 + k * 6.6], [37.5 - k * 0.2, 37 + k * 6.6]], 0.6);
		for (const yy of [9, 24.5, 28]) draw(s, arc(25, yy, 9.4, 2, 10, 170, 8), 0.6);
		draw(s, [[16, 10], [34, 7]], 0.6);
		for (const [x, y] of [[4, 20], [46, 20]] as P[]) draw(s, [[x - 3, y], [x + 3, y + 1.5]], 0.5);
		for (const [x, y] of [[5, 44], [45, 44]] as P[]) draw(s, [[x - 3, y - 2], [x + 3, y + 2]], 0.5);
	});
	const eyes = [ellipse(20.5, 18.5, 2, 1.7, 10), ellipse(29.5, 18.5, 2, 1.7, 10)];
	for (const eye of eyes) dab(s, eye, YELLOW);
	return finish(s, '0 0 50 96', [], out + marks);
}

// A torch flame in two frames of 16 x 22.
function flames(): string {
	const s = sheet(7501);
	const marks: string[] = [];
	for (const [i, lean] of [[0, -1.5], [1, 1.5]] as const) {
		const ox = i * 16;
		const outer: P[] = [[ox + 8 + lean * 2, 1], [ox + 13, 11], [ox + 12.5, 17], [ox + 8, 21], [ox + 3.5, 17], [ox + 3, 11]];
		const inner: P[] = [[ox + 8 + lean, 8], [ox + 10.5, 14], [ox + 8, 19], [ox + 5.5, 14]];
		dab(s, outer, ORANGE);
		dab(s, inner, YELLOW);
		marks.push(onAccent(s, () => loop(s, outer, 0.9)));
	}
	return finish(s, '0 0 32 22', [], marks.join(''));
}

// Outside, 200 x 280: the cliff with the tomb door at x 24 to 86, y 110 to 200, under a lintel at x 4 to 104, y 88 to 110, the desert, the sun.
function outside(): string {
	const s = sheet(7601);
	const marks: string[] = [];
	const cliff: P[] = [[0, 52], [14, 44], [30, 54], [48, 46], [66, 56], [84, 50], [100, 66], [108, 100], [110, 200], [0, 200]];
	const door: P[] = [[26, 110], [84, 110], [86, 200], [24, 200]];
	const lintel = box(4, 88, 104, 110);
	dab(s, cliff, STONE);
	dab(s, door, PIT);
	dab(s, lintel, LID);
	marks.push(onAccent(s, () => {
		loop(s, cliff, 1.6);
		loop(s, lintel, 1.4);
		loop(s, door, 1.2);
		for (const [a, b] of [[[6, 70], [30, 68]], [[66, 76], [92, 80]], [[4, 140], [16, 144]], [[90, 130], [104, 126]], [[92, 172], [106, 170]], [[4, 178], [16, 174]]] as P[][]) draw(s, [a, b], 0.6);
		shade(s, [[94, 68], [100, 66], [108, 100], [110, 200], [96, 200]], -0.9, 2.2);
		shade(s, [[26, 110], [84, 110], [84, 115], [26, 115]], -0.2, 1.2);
		for (const x of [11, 97]) loop(s, ellipse(x, 99, 2.8, 2.8, 12), 0.7);
	}));
	// The desert: far dunes, the ground line, ridges, stones and a few dry tufts.
	draw(s, [[110, 168], [134, 160], [156, 164], [178, 156], [200, 160]], 1);
	draw(s, [[124, 182], [150, 176], [176, 180], [200, 176]], 0.7);
	draw(s, [[0, 200], [200, 201]], 1.4);
	const ground: P[] = [[0, 201], [200, 201], [200, 280], [0, 280]];
	dab(s, ground, SAND);
	marks.push(onAccent(s, () => {
		for (const [x, y] of [[20, 214], [150, 212], [90, 272], [176, 266], [40, 268], [124, 230], [64, 222], [188, 236], [12, 250], [140, 262]] as P[]) draw(s, arc(x, y, 9, 2, 200, 340, 6), 0.6);
		draw(s, [[24, 201], [18, 209], [92, 209], [86, 201]], 0.8);
		for (const [x, y, r] of [[16, 236, 5], [184, 252, 6], [118, 270, 4], [58, 262, 3.5]] as const) {
			const stone = ellipse(x, y, r, r * 0.6, 14);
			dab(s, stone, STONE);
			loop(s, stone, 0.9);
			shade(s, ellipse(x + r * 0.3, y + r * 0.2, r * 0.6, r * 0.35, 10), -0.9, 1.4);
		}
		for (const [x, y] of [[150, 240], [30, 222], [104, 252]] as P[]) for (const lean of [-3, 0, 3]) draw(s, [[x, y], [x + lean, y - 5 - Math.abs(lean) * -0.3]], 0.7);
	}));
	const sun = ellipse(170, 36, 12, 12, 24);
	dab(s, sun, YELLOW);
	marks.push(onAccent(s, () => loop(s, sun, 1.2)));
	for (let k = 0; k < 8; k++) {
		const a = (k / 8) * Math.PI * 2;
		draw(s, [[170 + Math.cos(a) * 16, 36 + Math.sin(a) * 16], [170 + Math.cos(a) * 20, 36 + Math.sin(a) * 20]], 0.8);
	}
	return finish(s, '0 0 200 280', [], marks.join(''));
}

const butt = (points: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="butt" stroke-linejoin="round" d="M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;
const part = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

type Pose = 'flee' | 'flee2' | 'carry' | 'heave' | 'cheer';

type Body = {
	face: 'left' | 'right' | 'front';
	head: P;
	torso: P[];
	legs: P[][];
	arms: P[][];
	pack?: P[];
	sack?: P[];
	mouth: 'o' | 'grin' | 'grit';
};

const BODIES: Record<Pose, Body> = {
	flee: {
		face: 'left', head: [31, 11], mouth: 'o',
		torso: [[24, 19], [35, 21], [28, 40], [17, 37]],
		legs: [[[24, 38], [33, 46], [41, 55]], [[20, 37], [12, 45], [4, 41]]],
		arms: [[[25, 23], [17, 17], [11, 9]], [[31, 24], [39, 29], [45, 24]]],
		pack: [[17, 21], [24, 19], [20, 35], [12, 33]],
	},
	flee2: {
		face: 'left', head: [31, 12], mouth: 'o',
		torso: [[24, 20], [35, 22], [28, 41], [17, 38]],
		legs: [[[24, 39], [29, 51], [30, 63]], [[20, 38], [14, 48], [6, 54]]],
		arms: [[[25, 24], [18, 28], [11, 25]], [[31, 25], [38, 19], [43, 12]]],
		pack: [[17, 22], [24, 20], [20, 36], [12, 34]],
	},
	carry: {
		face: 'right', head: [29, 14], mouth: 'grit',
		torso: [[21, 22], [33, 22], [30, 41], [19, 41]],
		legs: [[[22, 40], [27, 51], [31, 63]], [[27, 40], [22, 51], [18, 63]]],
		arms: [[[23, 25], [18, 17], [15, 9]], [[31, 25], [37, 32], [41, 28]]],
		sack: [[2, 8], [18, 2], [28, 10], [25, 24], [10, 27], [0, 19]],
	},
	heave: {
		face: 'right', head: [28, 15], mouth: 'grit',
		torso: [[20, 23], [32, 23], [30, 42], [19, 42]],
		legs: [[[22, 41], [24, 52], [23, 63]], [[27, 41], [30, 52], [30, 63]]],
		arms: [[[22, 26], [18, 18], [15, 10]], [[30, 26], [36, 33], [40, 30]]],
		sack: [[1, 9], [17, 3], [27, 11], [24, 25], [9, 28], [-1, 20]],
	},
	cheer: {
		face: 'front', head: [24, 14], mouth: 'grin',
		torso: [[17, 22], [31, 22], [30, 41], [18, 41]],
		legs: [[[21, 40], [19, 52], [16, 63]], [[27, 40], [29, 52], [32, 63]]],
		arms: [[[18, 25], [13, 18], [11, 10]], [[30, 25], [35, 33], [33, 41]]],
		sack: [[31, 42], [47, 41], [50, 64], [30, 64]],
	},
};

// The explorer in a 50 x 66 cell, feet on y 64: headlamp, pink scarf, backpack, khaki shirt and shorts. Fleeing, he runs right and looks back.
function explorer(s: Sheet, ox: number, pose: Pose): string {
	const b = BODIES[pose];
	const at = (x: number, y: number): P => [ox + x, y];
	const line = (points: P[]): P[] => points.map(([x, y]) => at(x, y));
	const [hx, hy] = b.head;
	const look = b.face === 'left' ? -1 : 1;
	let out = '';
	const extra: string[] = [];
	if (b.sack && pose === 'cheer') {
		const sack = line(b.sack);
		dab(s, sack, SACK);
		extra.push(onAccent(s, () => {
			loop(s, sack, 1.2);
			draw(s, line([[31, 47], [48, 46]]), 0.8);
			for (const [x, y] of [[34, 41], [39, 39.5], [44, 41], [41, 43]] as P[]) {
				const coin = ellipse(ox + x, y, 3, 1.6, 12);
				dab(s, coin, YELLOW);
				draw(s, [...coin, coin[0]!], 0.7);
			}
		}));
		out += extra.pop();
	}
	for (const leg of b.legs) {
		const [hip, knee, foot] = leg;
		if (hip && knee && foot) out += limb(line([part(hip, knee, 0.3), knee, foot]), 4.4, SKIN);
	}
	for (const leg of b.legs) {
		const [hip, knee] = leg;
		if (!hip || !knee) continue;
		const shorts = [hip, part(hip, knee, 0.6)];
		out += butt(line(shorts), 8, DARK) + butt(line(shorts), 6, KHAKI);
	}
	if (b.pack) dab(s, line(b.pack), SACK);
	if (b.sack && pose !== 'cheer') dab(s, line(b.sack), SACK);
	const torso = line(b.torso);
	dab(s, torso, KHAKI);
	const head = ellipse(ox + hx, hy, 6.4, 6.9, 22);
	dab(s, head, SKIN);
	const marks = onAccent(s, () => {
		if (b.pack) loop(s, line(b.pack), 1);
		if (b.sack && pose !== 'cheer') {
			loop(s, line(b.sack), 1.2);
			draw(s, line([[4, 12], [24, 8]]), 0.7);
		}
		loop(s, torso, 1.1);
		for (const leg of b.legs) {
			const foot = leg.at(-1);
			if (!foot) continue;
			const boot = ellipse(ox + foot[0] + 1.6 * (b.face === 'front' ? 0 : 1), foot[1] + 0.6, 3.6, 2, 10);
			dab(s, boot, HAIR);
			loop(s, boot, 0.8);
		}
		loop(s, head, 1.2);
		const hair = arc(ox + hx, hy - 1, 6.8, 6.6, 190, 350, 10);
		dab(s, hair.concat([[ox + hx + 6, hy - 3], [ox + hx - 6, hy - 3]]), HAIR);
		draw(s, [at(hx - 6, hy - 4.4), at(hx + 6, hy - 4.4)], 1.1);
		const lamp = b.face === 'front' ? ellipse(ox + hx, hy - 4.6, 2.2, 1.8, 10) : ellipse(ox + hx + 5.4 * look, hy - 4.4, 1.6, 2, 10);
		dab(s, lamp, YELLOW);
		loop(s, lamp, 0.7);
		const scarf: P[] = line([[hx - 4.6, hy + 7.6], [hx + 4.6, hy + 7.6], [hx + 2.6, hy + 10.4], [hx - 2.6, hy + 10.4]]);
		dab(s, scarf, PINK);
		loop(s, scarf, 0.7);
		if (b.face === 'front') {
			dot(s, ox + hx - 2.6, hy, 0.9);
			dot(s, ox + hx + 2.6, hy, 0.9);
			draw(s, arc(ox + hx, hy + 2.2, 3.4, 2.8, 10, 170, 8), 1);
			draw(s, [at(hx - 3.2, hy + 2.6), at(hx + 3.2, hy + 2.6)], 0.6);
		} else {
			// Wide eye and raised brow when looking back; gritted teeth under the sack.
			const ex = hx + 3 * look;
			if (b.mouth === 'o') {
				loop(s, ellipse(ox + ex, hy - 0.6, 1.6, 1.9, 10), 0.7);
				dot(s, ox + ex + 0.5 * look, hy - 0.4, 0.7);
				draw(s, arc(ox + ex, hy - 4, 2, 1, 200, 340, 5), 0.7);
				loop(s, ellipse(ox + hx + 3.6 * look, hy + 3.8, 1.2, 1.7, 10), 0.8);
			} else {
				dot(s, ox + ex, hy - 0.4, 0.9);
				draw(s, [at(hx + 1.6 * look, hy + 3.4), at(hx + 5 * look, hy + 3)], 0.8);
				draw(s, [at(hx + 2 * look, hy + 4.4), at(hx + 4.8 * look, hy + 4.1)], 0.5);
			}
			draw(s, [at(hx + 6.2 * look, hy + 0.4), at(hx + 7.6 * look, hy + 2), at(hx + 6 * look, hy + 2.6)], 0.7);
		}
	});
	let after = '';
	for (const arm of b.arms) after += limb(line(arm), 3.8, SKIN);
	if (pose === 'cheer') {
		const cup: P[] = line([[6, 0], [18, 0], [16, 6], [13, 8], [13, 11], [16, 12.5], [8, 12.5], [11, 11], [11, 8], [8, 6]]);
		dab(s, cup, YELLOW);
		extra.push(onAccent(s, () => {
			loop(s, cup, 1);
			for (const [x, y] of [[3, 4], [21, 3]] as P[]) {
				draw(s, [at(x - 2, y), at(x + 2, y)], 0.6);
				draw(s, [at(x, y - 2), at(x, y + 2)], 0.6);
			}
		}));
	}
	if (b.mouth === 'o') {
		extra.push(onAccent(s, () => {
			for (const [y, len] of [[24, 7], [32, 9], [44, 6]] as const) draw(s, [at(9 - len, y), at(9, y)], 0.7);
			for (const [x, y, r] of [[2, 60, 2.8], [8, 63, 2]] as const) loop(s, ellipse(ox + x, y, r, r * 0.7, 10), 0.7);
		}));
	}
	if (b.mouth === 'o')
		for (const [x, y] of [[hx + 8, hy - 7], [hx + 10.5, hy - 2]] as P[]) {
			const drop: P[] = [at(x, y - 2.2), at(x + 1.3, y + 0.4), at(x, y + 1.4), at(x - 1.3, y + 0.4)];
			dab(s, drop, '#a9cdea');
			extra.push(onAccent(s, () => loop(s, drop, 0.6)));
		}
	return out + marks + after + extra.join('');
}

// Frames drawn in a 50 x 66 cell, each placed in a full 200 x 280 scene with its feet at (x, y), side by side.
function scenes(frames: { drawing: string; x: number; y: number }[], k = 1.3): string {
	const first = frames[0]!.drawing;
	const head = first.slice(0, first.lastIndexOf('</style>') + 8);
	const inner = frames
		.map(({ drawing, x, y }, i) => {
			const body = drawing.slice(drawing.lastIndexOf('</style>') + 8, drawing.lastIndexOf('</svg>'));
			return `<svg x="${i * 200 + x - 25 * k}" y="${y - 64 * k}" width="${50 * k}" height="${66 * k}" viewBox="0 0 50 66" overflow="visible">${body}</svg>`;
		})
		.join('');
	return head.replace(/viewBox="[^"]*"/, `viewBox="0 0 ${frames.length * 200} 280"`) + inner + '</svg>';
}

function explorerFrame(pose: Pose): string {
	const s = sheet(7701 + pose.length);
	return finish(s, '0 0 50 66', [], explorer(s, 0, pose));
}

type Shamble = 'left' | 'right' | 'held';

// The mummy outside in a 50 x 66 cell, feet on y 64, facing right: wrapped in bands with dark gaps, lit eyes, arms out, loose ends hanging. Held, it leans hard into the bandage that holds it back.
function shambler(s: Sheet, ox: number, pose: Shamble): string {
	const at = (x: number, y: number): P => [ox + x, y];
	const line = (points: P[]): P[] => points.map(([x, y]) => at(x, y));
	const held = pose === 'held';
	const lean = held ? 8 : 2;
	const hx = 26 + lean;
	const hy = 10;
	const neck: P = [hx - 3, 18];
	const hip: P = [22, 41];
	const legs: P[][] = {
		left: [[[20, 40], [17, 52], [14, 63]], [[25, 40], [28, 52], [32, 63]]],
		right: [[[20, 40], [21, 52], [21, 63]], [[25, 40], [25, 52], [26, 63]]],
		held: [[[20, 40], [13, 51], [6, 61]], [[25, 40], [30, 52], [33, 63]]],
	}[pose];
	const arms: P[][] = held
		? [[[hx, 24], [hx + 9, 23], [hx + 17, 20]], [[hx - 2, 27], [hx + 8, 28], [hx + 17, 26]]]
		: [[[hx, 23], [hx + 10, 23], [hx + 19, 22]], [[hx - 2, 26], [hx + 8, 27], [hx + 17, 26]]];
	const wrap = (points: P[], w: number) => {
		let path = limb(line(points), w, WRAP);
		path += onAccent(s, () => {
			for (let i = 1; i < points.length; i++) {
				const a = points[i - 1]!;
				const c = points[i]!;
				const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
				const nx = -(c[1] - a[1]) / len;
				const ny = (c[0] - a[0]) / len;
				for (let k = 0.2; k < 1; k += 0.3) {
					const [x, y] = part(a, c, k);
					draw(s, [at(x - nx * w * 0.5 - 0.6, y - ny * w * 0.5), at(x + nx * w * 0.5 + 0.6, y + ny * w * 0.5 + 0.8)], 0.5);
				}
			}
		});
		return path;
	};
	let out = '';
	for (const leg of legs) out += wrap(leg, 5.6);
	out += wrap(arms[1]!, 4.6);
	// The torso: one wrapped shape, bands drawn across it, two dark gaps where it has come loose.
	const core: P[] = line([[neck[0] - 7, 18], [neck[0] + 6, 18], [hip[0] + 6.5, 41], [hip[0] - 6.5, 41]]);
	dab(s, core, WRAP);
	const gaps: P[][] = [0.38, 0.78].map((k) => {
		const [cx, cy] = part(neck, hip, k);
		return line([[cx - 5, cy - 0.6], [cx + 4, cy - 1.4], [cx + 4, cy + 0.2], [cx - 5, cy + 1]]);
	});
	for (const gap of gaps) dab(s, gap, PIT);
	const head = ellipse(ox + hx, hy, 7.2, 7.8, 22);
	dab(s, head, WRAP);
	const eyes: P[] = line([[hx - 0.5, 8.6], [hx + 7, 8.2], [hx + 7, 11.6], [hx - 0.5, 12]]);
	dab(s, eyes, PIT);
	const marks = onAccent(s, () => {
		loop(s, core, 1.6);
		shade(s, line([[neck[0] - 6.5, 19], [neck[0] - 2.5, 19], [hip[0] - 2.5, 40], [hip[0] - 6, 40]]), -0.9, 2);
		for (let k = 0; k < 7; k++) {
			const [cx, cy] = part(neck, hip, 0.08 + k * 0.14);
			const tilt = k % 2 ? 1.6 : -1.6;
			draw(s, [at(cx - 7.2, cy + tilt), at(cx + 6.8, cy - tilt)], 0.6);
		}
		loop(s, head, 1.1);
		for (const [y, d] of [[4, 0.8], [15, -0.6]] as const) draw(s, [at(hx - 6.6, y + d), at(hx + 6.6, y - d)], 0.6);
		draw(s, [at(hx - 6.8, 9), at(hx - 1, 8.4)], 0.5);
	});
	let after = '';
	for (const x of [hx + 1.9, hx + 5.3]) {
		const eye = ellipse(ox + x, 10.1, 1.5, 1.3, 10);
		after += `<path fill="${YELLOW}" d="M${eye.map(([ex, ey]) => `${ex.toFixed(2)},${ey.toFixed(2)}`).join('L')}Z"/>`;
	}
	after += wrap(arms[0]!, 4.6);
	// Loose ends: one hangs from the back of the head, one from the near arm.
	after += limb(line([[hx - 6, 12], [hx - 8.5, 18], [hx - 7, 24]]), 1.8, WRAP);
	const [, elbow, hand] = arms[0]!;
	if (elbow && hand) {
		const [x, y] = part(elbow, hand, 0.4);
		after += limb(line([[x, y + 2], [x + 1, y + 8], [x - 1, y + 12]]), 1.8, WRAP);
	}
	if (held) after += onAccent(s, () => {
		for (const [x, y] of [[44, 4], [47, 11]] as P[]) draw(s, [at(x, y), at(x + 3, y - 1.5)], 0.6);
		draw(s, arc(ox + 6, 62, 4, 1.4, 200, 340, 6), 0.6);
	});
	return out + marks + after;
}

const SHAMBLES: Shamble[] = ['left', 'right', 'held'];

function mummyFrame(pose: Shamble): string {
	const s = sheet(7801 + pose.length);
	return finish(s, '0 0 50 66', [], shambler(s, 0, pose));
}

// The bandage pulled tight from inside the door to the held mummy's back, 200 x 280 over the outside scene.
function snag(): string {
	const s = sheet(7901);
	const a: P = [56, 172];
	const c: P = [89, 210];
	const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
	const nx = (-(c[1] - a[1]) / len) * 1.1;
	const ny = ((c[0] - a[0]) / len) * 1.1;
	const strip: P[] = [[a[0] - nx, a[1] - ny], [c[0] - nx, c[1] - ny], [c[0] + nx, c[1] + ny], [a[0] + nx, a[1] + ny]];
	dab(s, strip, WRAP);
	const marks = onAccent(s, () => {
		draw(s, [strip[0]!, strip[1]!], 0.7);
		draw(s, [strip[3]!, strip[2]!], 0.7);
	});
	return finish(s, '0 0 200 280', [], marks);
}

// The hint under the first lid, 24 x 34: a pink arrow pointing toward you, the way the lid slides.
function hint(): string {
	const s = sheet(7971);
	const arrow: P[] = [[9, 2], [15, 2], [15, 19], [21, 19], [12, 32], [3, 19], [9, 19]];
	dab(s, arrow, PINK);
	const marks = onAccent(s, () => loop(s, arrow, 1.2));
	for (const x of [3, 21]) draw(s, [[x, 4], [x, 13]], 0.8);
	return finish(s, '0 0 24 34', [], marks);
}

// Coins dropped in the sand, 60 x 10.
function trail(): string {
	const s = sheet(7951);
	const marks: string[] = [];
	for (const [x, y] of [[4, 6], [17, 4], [28, 7], [41, 5], [53, 6.5]] as P[]) {
		const coin = ellipse(x, y, 3.2, 1.7, 14);
		dab(s, coin, YELLOW);
		marks.push(onAccent(s, () => draw(s, [...coin, coin[0]!], 0.7)));
	}
	return finish(s, '0 0 60 10', [], marks.join(''));
}

write('links-tomb-hall', hall());
write('links-tomb-lid', lids());
write('links-tomb-gold', gold());
write('links-tomb-legs', legs());
write('links-tomb-riser', riser());
write('links-tomb-flame', flames());
write('links-tomb-outside', outside());
write('links-tomb-flee', scenes([{ drawing: explorerFrame('flee'), x: 167, y: 248 }, { drawing: explorerFrame('flee2'), x: 167, y: 248 }]));
write('links-tomb-haul', scenes([{ drawing: explorerFrame('carry'), x: 120, y: 248 }, { drawing: explorerFrame('heave'), x: 120, y: 248 }, { drawing: explorerFrame('cheer'), x: 120, y: 248 }]));
write('links-tomb-mummy', scenes(SHAMBLES.map((pose) => ({ drawing: mummyFrame(pose), x: 96, y: 248 }))));
write('links-tomb-snag', snag());
write('links-tomb-coins', trail());
write('links-tomb-hint', hint());
