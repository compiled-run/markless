// The rooftop run for Improve the docs "every page has the same shape": a sky, a far skyline, four roof tiles (roof, water tank, gap, washing line) and a parcel courier in eleven poses.
// Run from website/: node --experimental-strip-types scripts/example-art/improve-the-docs-shape-rooftops.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { DARK, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const ORANGE = '#f4a259';
const DENIM = '#8ea6cf';
const SKIN = '#c98d68';
const WOOD = '#e3b883';
const SKY = '#a9cdea';
const MINT = '#bfe3c7';

// The scene is 240 x 250: the roofs' top edge at y 150, the courier's tile from x 32 to 92.
const ROOF = 150;

// The sky that stays put: the sun, two clouds, three birds.
function sky(): string {
	const s = sheet(7101);
	const sun = ellipse(204, 34, 13, 13, 24);
	dab(s, sun, YELLOW);
	const sunInk = onAccent(s, () => loop(s, sun, 1.3));
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * Math.PI * 2;
		draw(s, [[204 + Math.cos(a) * 17, 34 + Math.sin(a) * 17], [204 + Math.cos(a) * 21, 34 + Math.sin(a) * 21]], 0.9);
	}
	const cloud = (x: number, y: number, w: number) => {
		const top = [...arc(x + w * 0.3, y, w * 0.22, 6, 180, 360, 8), ...arc(x + w * 0.62, y - 2, w * 0.26, 8, 180, 360, 8)];
		draw(s, [[x, y + 4], ...top, [x + w, y + 4]], 1.1);
		draw(s, [[x - 2, y + 4], [x + w + 3, y + 4]], 0.9);
	};
	cloud(22, 30, 40);
	cloud(110, 18, 30);
	for (const [x, y] of [[70, 50], [80, 46], [150, 40]] as P[]) draw(s, [[x - 4, y], ...arc(x - 2, y + 1, 2.2, 2, 200, 330, 4), ...arc(x + 2, y + 1, 2.2, 2, 210, 340, 4), [x + 4, y]], 0.8);
	return finish(s, '0 0 240 150', [], sunInk);
}

// The far city, 480 x 150, drawn to repeat: blocks, a water tower, a dome, an aerial, a crane.
function skyline(): string {
	const s = sheet(7201);
	const blocks: [number, number, number][] = [[0, 96, 34], [30, 70, 26], [52, 104, 30], [80, 84, 40], [118, 58, 22], [138, 92, 36], [172, 76, 28], [198, 110, 34], [230, 88, 30], [258, 64, 24], [280, 100, 38], [316, 80, 30], [344, 96, 26], [368, 72, 34], [400, 106, 28], [426, 86, 32], [456, 98, 24]];
	for (const [x, top, w] of blocks) {
		const outline: P[] = [[x, 150], [x, top], [x + w, top], [x + w, 150]];
		draw(s, outline, 0.9);
		for (let wy = top + 8; wy < 146; wy += 11)
			for (let wx = x + 5; wx < x + w - 6; wx += 8) if ((wx * 7 + wy * 3) % 5 !== 0) draw(s, [[wx, wy], [wx + 3, wy]], 0.6);
		shade(s, [[x + w - 7, top + 2], [x + w - 1, top + 2], [x + w - 1, 150], [x + w - 7, 150]], -0.9, 2.6);
	}
	// A water tower on its legs.
	draw(s, [[124, 58], [124, 46], [136, 46], [136, 58]], 0.9);
	draw(s, [[122, 46], [130, 39], [138, 46]], 0.9);
	draw(s, [[126, 58], [127, 52]], 0.6);
	draw(s, [[134, 58], [133, 52]], 0.6);
	// A dome on a block.
	draw(s, arc(296, 100, 12, 12, 180, 360, 12), 0.9);
	draw(s, [[296, 88], [296, 82]], 0.8);
	// An aerial mast.
	draw(s, [[268, 64], [268, 30]], 0.9);
	for (const y of [36, 44]) draw(s, [[263, y], [273, y]], 0.7);
	// A crane over a block.
	draw(s, [[410, 106], [410, 40]], 0.9);
	draw(s, [[396, 44], [450, 44]], 0.9);
	draw(s, [[410, 40], [440, 44]], 0.6);
	draw(s, [[440, 44], [440, 64]], 0.6);
	draw(s, [[436, 64], [444, 64], [444, 70], [436, 70], [436, 64]], 0.7);
	return finish(s, '0 0 480 150', []);
}

type Detail = 'plain' | 'escape' | 'flowers';

const BRICK = '#ebb9a0';
const GLASS = '#c9d8e6';
const COPING = '#d8d2c6';

// A flat fill with a straight edge, so neighbouring tiles meet without a seam.
const flat = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);

// The front of a building between x0 and x1, from the roof's top edge down: a coping band, brick and windows every 30, so the tiles meet.
function facade(s: Sheet, x0: number, x1: number, oy: number, detail: Detail): string {
	// One unit past each edge, so a tile's edge is never half see-through.
	flat(s, box(x0 - 1, oy + 6, x1 + 1, 160), BRICK);
	flat(s, box(x0 - 1, oy, x1 + 1, oy + 6), COPING);
	return onAccent(s, () => {
		draw(s, [[x0, oy + 6], [x1, oy + 6]], 1.4);
		shade(s, box(x0, oy + 1, x1, oy + 6), 0.4, 2);
		for (let by = oy + 12; by < 160; by += 7) {
			const off = (by % 14) === 0 ? 4 : 18;
			for (let bx = x0 + off; bx < x1 - 4; bx += 28) draw(s, [[bx, by], [bx + 5, by]], 0.5);
		}
		for (const wy of [oy + 18, oy + 66]) {
			for (let wx = Math.ceil((x0 - 8) / 30) * 30 + 8; wx + 14 <= x1; wx += 30) {
				const pane = roundRect(wx, wy, wx + 14, wy + 22, 1.5);
				const lit = (wx * 3 + wy) % 7 === 1;
				flat(s, pane, lit ? YELLOW : GLASS);
				loop(s, pane, 1.1);
				draw(s, [[wx + 7, wy + 1], [wx + 7, wy + 21]], 0.6);
				if (!lit) shade(s, box(wx + 1, wy + 1, wx + 13, wy + 21), -0.9, 3.2);
				draw(s, [[wx - 2, wy + 24], [wx + 16, wy + 24]], 0.9);
			}
		}
		const wy = oy + 18;
		if (detail === 'escape') {
			draw(s, [[x0 + 2, wy + 26], [x0 + 58, wy + 26]], 1.2);
			draw(s, [[x0 + 2, wy + 17], [x0 + 58, wy + 17]], 0.9);
			for (let x = x0 + 2; x <= x0 + 58; x += 4) draw(s, [[x, wy + 17], [x, wy + 26]], 0.5);
			draw(s, [[x0 + 30, wy + 26], [x0 + 44, wy + 44]], 1);
			draw(s, [[x0 + 34, wy + 26], [x0 + 48, wy + 44]], 1);
			for (let k = 1; k < 5; k++) draw(s, [[x0 + 30 + k * 3.5, wy + 26 + k * 4.5], [x0 + 34 + k * 3.5, wy + 26 + k * 4.5]], 0.6);
		}
		if (detail === 'flowers') {
			for (const wx of [x0 + 8, x0 + 38]) {
				const pot = box(wx - 2, wy + 22, wx + 16, wy + 27);
				const leaves: P[] = [[wx - 1, wy + 22], [wx + 2, wy + 16], [wx + 6, wy + 20], [wx + 9, wy + 15], [wx + 12, wy + 20], [wx + 15, wy + 16], [wx + 15, wy + 22]];
				flat(s, leaves, '#a8cf8e');
				flat(s, pot, '#e07a6a');
				loop(s, leaves, 0.8);
				for (const x of [wx + 2, wx + 9, wx + 15]) dot(s, x, wy + 16, 1.4);
				loop(s, pot, 1);
			}
		}
	});
}

// Five tiles, 60 x 160 each, standing on the scene's y 90: a roof, a roof with a water tank, a gap, a washing line, and that line once its shorts are on his face.
function roofs(): string {
	const s = sheet(7301);
	const top = ROOF - 90;
	let marks = '';

	// 0: a plain roof, a vent at the back.
	marks += facade(s, 0, 60, top, 'plain');
	draw(s, [[0, top], [60, top]], 1.6);
	draw(s, [[40, top], [40, top - 8], [48, top - 8], [48, top]], 0.9);
	draw(s, [[39, top - 8], [44, top - 12], [49, top - 8]], 0.9);

	// 1: a roof with a wooden water tank on stilts at the back.
	const ox = 60;
	marks += facade(s, ox, ox + 60, top, 'escape');
	draw(s, [[ox, top], [ox + 60, top]], 1.6);
	const tank = roundRect(ox + 16, top - 40, ox + 44, top - 14, 2);
	dab(s, tank, WOOD);
	marks += onAccent(s, () => {
		loop(s, tank, 1.2);
		for (const y of [top - 32, top - 22]) draw(s, [[ox + 16, y], [ox + 44, y]], 0.7);
		for (const x of [ox + 23, ox + 30, ox + 37]) draw(s, [[x, top - 39], [x, top - 15]], 0.4);
	});
	draw(s, [[ox + 14, top - 40], [ox + 30, top - 52], [ox + 46, top - 40]], 1.2);
	for (const x of [ox + 18, ox + 30, ox + 42]) draw(s, [[x, top - 14], [x + (x - ox - 30) * 0.15, top - 1]], 0.9);
	draw(s, [[ox + 19, top - 8], [ox + 41, top - 8]], 0.6);

	// 2: the gap between two buildings: their brick edges and the dark alley far below.
	const gx = 120;
	const left = 12;
	const right = 48;
	for (const [x0, x1] of [[gx - 1, gx + left], [gx + right, gx + 61]]) {
		flat(s, box(x0, top + 6, x1, 160), BRICK);
		flat(s, box(x0, top, x1, top + 6), COPING);
	}
	marks += onAccent(s, () => {
		for (const [x0, x1] of [[gx, gx + left], [gx + right, gx + 60]]) {
			draw(s, [[x0, top + 6], [x1, top + 6]], 1.4);
			shade(s, box(x0, top + 1, x1, top + 6), 0.4, 2);
			for (let by = top + 12; by < 160; by += 14) draw(s, [[x0 + 3, by], [x0 + 8, by]], 0.5);
		}
		draw(s, [[gx + left, top], [gx + left, 160]], 1.6);
		draw(s, [[gx + right, 160], [gx + right, top]], 1.6);
	});
	draw(s, [[gx, top], [gx + left, top]], 1.6);
	draw(s, [[gx + right, top], [gx + 60, top]], 1.6);
	const alley = box(gx + left + 0.8, top + 1, gx + right - 0.8, 160);

	// 3 and 4: a washing line on two poles: a shirt, a pair of polka-dot shorts (gone from 4), a sock.
	for (const lx of [180, 240]) {
		const full = lx === 180;
		marks += facade(s, lx, lx + 60, top, 'flowers');
		draw(s, [[lx, top], [lx + 60, top]], 1.6);
		for (const x of [lx + 5, lx + 55]) {
			draw(s, [[x, top], [x, top - 46]], 1.4);
			draw(s, [[x - 4, top - 46], [x + 4, top - 46]], 1.2);
		}
		const sag = (x: number) => top - 44 + Math.sin(((x - lx - 5) / 50) * Math.PI) * (full ? 5 : 7);
		draw(s, Array.from({ length: 11 }, (_, i): P => [lx + 5 + i * 5, sag(lx + 5 + i * 5)]), 1);
		const shirt: P[] = [[lx + 10, sag(lx + 10)], [lx + 24, sag(lx + 24)], [lx + 26, sag(lx + 24) + 5], [lx + 22, sag(lx + 24) + 6], [lx + 22, sag(lx + 24) + 16], [lx + 12, sag(lx + 10) + 16], [lx + 12, sag(lx + 10) + 6], [lx + 8, sag(lx + 10) + 5]];
		const shorts: P[] = [[lx + 28, sag(lx + 28)], [lx + 41, sag(lx + 41)], [lx + 42, sag(lx + 41) + 13], [lx + 36, sag(lx + 41) + 13], [lx + 34.5, sag(lx + 35) + 6], [lx + 33, sag(lx + 28) + 13], [lx + 27, sag(lx + 28) + 13]];
		const sock = (x: number): P[] => [[x, sag(x)], [x + 3.5, sag(x)], [x + 3.5, sag(x) + 8], [x + 6, sag(x) + 10], [x + 5, sag(x) + 13], [x, sag(x) + 11]];
		dab(s, shirt, MINT);
		if (full) dab(s, shorts, PINK);
		dab(s, sock(lx + 45), SKY);
		marks += onAccent(s, () => {
			loop(s, shirt, 1.1);
			draw(s, [[lx + 17, sag(lx + 17) + 1], [lx + 17, sag(lx + 17) + 15]], 0.5);
			if (full) {
				loop(s, shorts, 1.1);
				for (const [dx, dy] of [[31, 3], [37, 4], [30, 9], [39, 9]] as P[]) dot(s, lx + dx, sag(lx + dx) + dy, 0.9);
			}
			loop(s, sock(lx + 45), 1);
			for (const x of [lx + 11, lx + 23, lx + 29, lx + 40, lx + 46]) draw(s, [[x, sag(x) - 2], [x, sag(x) + 2]], 1.1);
		});
	}
	return finish(s, '0 0 300 160', [], marks, [alley]);
}

const band = (limb: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${limb.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;

type Face = 'side' | 'front' | 'up' | 'covered';
type Pose = {
	head: P;
	face: Face;
	mouth: 'smile' | 'open' | 'o' | 'grit';
	shoulder: P;
	hip: P;
	arms: [P[], P[]];
	legs: [P[], P[]];
	cap?: P;
	bare?: boolean;
	extra?: 'sweat' | 'stars' | 'line' | 'puffs';
};

// Eleven cells of 60 x 70, feet on y 66, facing right: ready, four strides, jump, slide, the look down, the drop (his cap is its own drawing), the shorts in his face, flat on his back.
const poses: Pose[] = [
	{ head: [31, 16], face: 'side', mouth: 'smile', shoulder: [30, 27], hip: [29, 44], arms: [[[28, 29], [26, 36], [30, 41]], [[32, 29], [35, 36], [39, 34]]], legs: [[[27, 44], [24, 55], [25, 66]], [[31, 44], [35, 54], [34, 66]]] },
	{ head: [35, 16], face: 'side', mouth: 'grit', shoulder: [32, 27], hip: [29, 43], arms: [[[30, 29], [24, 34], [20, 40]], [[34, 29], [40, 33], [45, 29]]], legs: [[[27, 43], [22, 52], [14, 58]], [[31, 43], [38, 52], [43, 63]]] },
	{ head: [35, 14], face: 'side', mouth: 'grit', shoulder: [32, 25], hip: [29, 41], arms: [[[30, 27], [28, 34], [31, 39]], [[34, 27], [33, 34], [36, 38]]], legs: [[[27, 41], [36, 47], [30, 55]], [[31, 41], [31, 52], [29, 64]]] },
	{ head: [35, 16], face: 'side', mouth: 'grit', shoulder: [32, 27], hip: [29, 43], arms: [[[30, 29], [40, 33], [45, 29]], [[34, 29], [24, 34], [20, 40]]], legs: [[[27, 43], [38, 52], [43, 63]], [[31, 43], [22, 52], [14, 58]]] },
	{ head: [35, 14], face: 'side', mouth: 'grit', shoulder: [32, 25], hip: [29, 41], arms: [[[30, 27], [33, 34], [36, 38]], [[34, 27], [28, 34], [31, 39]]], legs: [[[27, 41], [31, 52], [29, 64]], [[31, 41], [36, 47], [30, 55]]] },
	{ head: [34, 12], face: 'side', mouth: 'open', shoulder: [31, 23], hip: [29, 39], arms: [[[29, 25], [36, 19], [42, 13]], [[33, 25], [26, 20], [24, 13]]], legs: [[[27, 39], [37, 43], [32, 52]], [[31, 39], [41, 45], [36, 55]]] },
	{ head: [14, 46], face: 'side', mouth: 'grit', shoulder: [19, 52], hip: [31, 60], arms: [[[18, 54], [12, 59], [8, 64]], [[20, 53], [26, 49], [33, 50]]], legs: [[[30, 60], [40, 57], [48, 63]], [[33, 61], [43, 64], [55, 65]]], cap: [13, 41] },
	{ head: [31, 14], face: 'front', mouth: 'o', shoulder: [30, 25], hip: [29, 41], arms: [[[27, 27], [21, 31], [18, 37]], [[33, 27], [39, 31], [42, 37]]], legs: [[[27, 41], [21, 50], [18, 56]], [[31, 41], [38, 47], [43, 55]]], extra: 'sweat' },
	{ head: [30, 26], face: 'up', mouth: 'o', shoulder: [30, 36], hip: [30, 52], arms: [[[27, 37], [21, 27], [19, 18]], [[33, 37], [39, 27], [41, 18]]], legs: [[[28, 52], [24, 60], [21, 67]], [[32, 52], [37, 60], [40, 67]]], bare: true, extra: 'puffs' },
	{ head: [20, 22], face: 'covered', mouth: 'o', shoulder: [23, 32], hip: [32, 46], arms: [[[22, 34], [14, 30], [8, 34]], [[24, 33], [17, 39], [11, 43]]], legs: [[[31, 46], [41, 49], [50, 46]], [[33, 46], [44, 53], [53, 52]]], extra: 'line' },
	{ head: [9, 59], face: 'covered', mouth: 'o', shoulder: [17, 61], hip: [33, 62], arms: [[[17, 61], [12, 52], [9, 46]], [[19, 62], [24, 55], [28, 50]]], legs: [[[32, 62], [40, 52], [46, 44]], [[35, 62], [45, 56], [52, 48]]], extra: 'stars' },
];

function cap(s: Sheet, at: P, face: Face, fill: (poly: P[], colour: string) => string): string {
	const [x, y] = at;
	const dome = [...arc(x, y, 7.2, 5.4, 180, 360, 10)];
	if (face === 'side') dome.push([x + 7.2, y + 0.6], [x - 6, y + 0.8], [x - 13, y + 0.4], [x - 13, y - 1.4], [x - 7, y - 1]);
	else dome.push([x + 7.2, y + 0.6], [x - 7.2, y + 0.6]);
	return fill(dome, YELLOW) + onAccent(s, () => {
		loop(s, dome, 1);
		dot(s, x, y - 5.5, 0.8);
	});
}

function courier(s: Sheet, cell: number, pose: Pose): string {
	const ox = cell * 60;
	// Fills go in drawing order, so the near limbs cover the body.
	const fill = (poly: P[], colour: string) => `<path fill="${colour}" d="${pathOf(poly, true)}"/>`;
	const at = ([x, y]: P): P => [ox + x, y];
	const all = (points: P[]) => points.map(at);
	const [hx, hy] = at(pose.head);
	const [sx, sy] = at(pose.shoulder);
	const [ix, iy] = at(pose.hip);
	let out = '';
	// The far leg and arm first, then the bag, the body, the near leg, the head and the near arm.
	const limb = (points: P[], w: number, colour: string) => band(all(points), w + 2, DARK) + band(all(points), w, colour);
	const foot = (points: P[]) => {
		const end = all(points).at(-1);
		const before = all(points).at(-2);
		if (!end || !before) return '';
		const ahead = end[0] >= before[0] - 6 ? 1 : -1;
		const shoe: P[] = [[end[0] - 2.5 * ahead, end[1] - 2], [end[0] + 4.5 * ahead, end[1] - 1], [end[0] + 5 * ahead, end[1] + 1.8], [end[0] - 3 * ahead, end[1] + 1.8]];
		return fill(shoe, CREAM) + onAccent(s, () => loop(s, shoe, 0.8));
	};
	out += limb(pose.legs[0], 3.6, DENIM) + foot(pose.legs[0]);
	out += limb(pose.arms[0], 3, ORANGE);
	const [nx, ny] = [iy - sy, sx - ix];
	const len = Math.hypot(nx, ny) || 1;
	const [ux, uy] = [(nx / len) * 6.2, (ny / len) * 6.2];
	const torso: P[] = [[sx + ux, sy + uy], [sx - ux, sy - uy], [ix - ux * 0.9, iy - uy * 0.9], [ix + ux * 0.9, iy + uy * 0.9]];
	const bagAt: P = [ix - ux * 1.4 - 2, iy - uy * 1.4 - 1];
	const bag = roundRect(bagAt[0] - 6, bagAt[1] - 5, bagAt[0] + 5, bagAt[1] + 4, 1.6);
	out += band([[hx, hy + 4], [sx, sy + 2]], 5.4, DARK) + band([[hx, hy + 4], [sx, sy + 2]], 3.4, SKIN);
	out += fill(bag, PINK) + fill(torso, ORANGE);
	out += onAccent(s, () => {
		loop(s, bag, 1);
		draw(s, [[bagAt[0] - 6, bagAt[1] - 1.5], [bagAt[0] + 5, bagAt[1] - 1.5]], 0.6);
		loop(s, torso, 1.1);
		draw(s, [[sx + ux * 0.9, sy + uy * 0.9], [bagAt[0] + 4, bagAt[1] - 4]], 0.9);
		draw(s, [[(sx + ix) / 2 + ux * 0.2, (sy + iy) / 2 + uy * 0.2], [ix + ux * 0.2, iy + uy * 0.2]], 0.4);
	});
	out += limb(pose.legs[1], 3.6, DENIM) + foot(pose.legs[1]);
	const head = ellipse(hx, hy, 6.4, 6.9, 20);
	out += fill(head, SKIN);
	out += onAccent(s, () => {
		loop(s, head, 1.1);
		if (pose.face === 'side') {
			draw(s, [[hx + 5.6, hy - 1], [hx + 7.6, hy + 1], [hx + 5.8, hy + 2]], 0.8);
			dot(s, hx + 3.2, hy - 1.4, 0.8);
			draw(s, arc(hx - 1.5, hy + 0.5, 1.4, 2, 90, 290, 6), 0.6);
			if (pose.mouth === 'smile') draw(s, arc(hx + 3.2, hy + 2.4, 2, 1.2, 20, 150, 6), 0.8);
			if (pose.mouth === 'grit') draw(s, [[hx + 2, hy + 3.6], [hx + 5, hy + 3.2]], 0.8);
			if (pose.mouth === 'open') loop(s, ellipse(hx + 3.6, hy + 3.6, 1.4, 1.7, 8), 0.7);
			if (pose.mouth === 'o') loop(s, ellipse(hx + 3.4, hy + 3.4, 1.2, 1.5, 8), 0.7);
		} else if (pose.face === 'front' || pose.face === 'up') {
			const ey = pose.face === 'up' ? hy - 2 : hy - 0.6;
			for (const ex of [hx - 2.4, hx + 2.4]) {
				loop(s, ellipse(ex, ey, 1.7, 2.1, 10), 0.6);
				dot(s, ex, ey + (pose.face === 'up' ? -0.8 : 0.4), 0.7);
			}
			loop(s, ellipse(hx, hy + 3.4, 1.4, 1.8, 8), 0.7);
		}
	});
	if (pose.face === 'covered') {
		const shorts: P[] = [[hx - 7, hy - 4], [hx + 6, hy - 6], [hx + 8, hy + 3], [hx + 1, hy + 4], [hx - 1, hy + 0.5], [hx - 3, hy + 5], [hx - 8, hy + 3]];
		out += fill(shorts, PINK);
		out += onAccent(s, () => {
			loop(s, shorts, 1);
			for (const [dx, dy] of [[-4, -1], [2, -3], [4, 1], [-5, 2.5]] as P[]) dot(s, hx + dx, hy + dy, 0.8);
		});
	}
	if (pose.bare) {
		const hair = arc(hx, hy - 0.5, 6.6, 7.2, 205, 335, 12);
		out += fill(hair, '#3a322b');
		draw(s, [[hx - 3, hy - 7], [hx - 4, hy - 10]], 0.8);
		draw(s, [[hx + 1, hy - 7.5], [hx + 1.5, hy - 11]], 0.8);
	}
	if (pose.face !== 'covered' && !pose.bare) out += cap(s, pose.cap ? at(pose.cap) : [hx - 0.3, hy - 4.6], pose.face, fill);
	out += limb(pose.arms[1], 3, ORANGE);
	for (const arm of pose.arms) {
		const hand = all(arm).at(-1);
		if (!hand) continue;
		const fist = ellipse(hand[0], hand[1], 1.9, 1.9, 8);
		out += fill(fist, SKIN) + onAccent(s, () => loop(s, fist, 0.7));
	}
	if (pose.extra === 'sweat') {
		const drop: P[] = [[hx + 8, hy - 7], [hx + 9.6, hy - 3.6], [hx + 8, hy - 2.4], [hx + 6.4, hy - 3.6]];
		out += fill(drop, SKY) + onAccent(s, () => loop(s, drop, 0.6));
		draw(s, [[hx - 9, hy - 9], [hx - 7, hy - 7]], 0.7);
		draw(s, [[hx + 9, hy - 10], [hx + 11, hy - 12]], 0.7);
	}
	if (pose.extra === 'puffs') for (const [x, y] of [[18, 62], [42, 62], [30, 66]] as P[]) draw(s, arc(ox + x, y, 3, 1.6, 180, 360, 6), 0.7);
	if (pose.extra === 'stars')
		for (const [x, y] of [[4, 46], [14, 44], [22, 48]] as P[]) {
			draw(s, [[ox + x - 2, y], [ox + x + 2, y]], 0.7);
			draw(s, [[ox + x, y - 2], [ox + x, y + 2]], 0.7);
		}
	if (pose.extra === 'line') {
		const sock: P[] = [[ox + 40, 8], [ox + 44, 6], [ox + 47, 12], [ox + 50, 13], [ox + 49, 16], [ox + 44, 15]];
		out += fill(sock, SKY) + onAccent(s, () => loop(s, sock, 0.8));
		for (const [x, y] of [[36, 10], [52, 20], [30, 8]] as P[]) draw(s, [[ox + x, y], [ox + x + 3, y - 2]], 0.6);
	}
	return out;
}

function couriers(): string {
	const s = sheet(7401);
	const marks = poses.map((pose, i) => courier(s, i, pose)).join('');
	return finish(s, `0 0 ${poses.length * 60} 70`, [], marks);
}

// His cap on its own, 24 x 12, for the fall: it floats down onto the ledge.
function lostCap(): string {
	const s = sheet(7501);
	const fill = (poly: P[], colour: string) => `<path fill="${colour}" d="${pathOf(poly, true)}"/>`;
	return finish(s, '0 0 24 12', [], cap(s, [15, 8.6], 'side', fill));
}

write('itd-run-sky', sky());
write('itd-run-cap', lostCap());
write('itd-run-skyline', skyline());
write('itd-run-roofs', roofs());
write('itd-run-courier', couriers());
