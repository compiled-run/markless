// The piñata for the Elements "use what the element can already do" take: a garden with a tree and a string of papel picado, a fringed donkey piñata on a rope (cracking more at every hit), a blindfolded girl with braids, her arms and the ribboned stick, the rope's frayed end and the sweets on the grass.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The garden is 240 x 220 with the grass at y 200. The rope hangs from the branch at (98, 30); the girl stands at x 186 with her shoulders at (186, 136).
const GROUND = 200;
const ROPE: P = [98, 30];
const BARK = '#c9a27a';
const SKIN = '#a8714a';
const DRESS = '#9cc4e4';
const PAPER = '#fbf6ea';
const STICK = '#e6c48f';
const LILAC = '#c3b1e1';

// A band of width `w` along a polyline, for arms, legs and the stick.
function band(points: P[], w: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	points.forEach((p, i) => {
		const a = points[Math.max(0, i - 1)] ?? p;
		const b = points[Math.min(points.length - 1, i + 1)] ?? p;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const n: P = [(-(b[1] - a[1]) / len) * (w / 2), ((b[0] - a[0]) / len) * (w / 2)];
		left.push([p[0] + n[0], p[1] + n[1]]);
		right.push([p[0] - n[0], p[1] - n[1]]);
	});
	return [...left, ...right.reverse()];
}

const move = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy]);

function garden(): string {
	const s = sheet(8101);
	let marks = '';

	// The grass: its line, the hatched ground and a few tufts.
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 220), 0.6, 4);
	for (const x of [40, 132, 150, 222])
		for (const [dx, dy] of [[-2, -6], [0, -8], [2.5, -5]] as const) draw(s, [[x, GROUND], [x + dx, GROUND + dy]], 0.9);

	// The tree on the left and its long branch over the garden.
	const trunk: P[] = [[4, GROUND], [8, 120], [12, 60], [16, 34], [30, 36], [28, 70], [26, 130], [30, GROUND]];
	const branch: P[] = [[26, 38], [70, 30], [120, 26], [176, 22], [178, 27], [122, 33], [72, 38], [28, 48]];
	dab(s, trunk, BARK);
	dab(s, branch, BARK);
	const leaves = [ellipse(20, 18, 26, 16, 20), ellipse(58, 12, 24, 12, 18), ellipse(150, 12, 22, 10, 18), ellipse(186, 16, 12, 8, 14)];
	for (const leaf of leaves) dab(s, leaf, GREEN);
	marks += onAccent(s, () => {
		loop(s, trunk, 1.8);
		loop(s, branch, 1.6);
		for (const y of [80, 110, 150, 176]) draw(s, [[12, y], [15, y + 6], [13, y + 12]], 0.7);
		draw(s, [[60, 34], [100, 30], [140, 27]], 0.6);
		shade(s, [[22, 60], [27, 60], [27, 190], [24, 190]], -0.9, 1.5);
		for (const leaf of leaves) loop(s, leaf, 1.2);
		for (const [x, y] of [[12, 16], [30, 22], [52, 10], [66, 14], [144, 10], [158, 14], [184, 16]] as P[]) draw(s, arc(x, y, 3, 2, 200, 340, 5), 0.6);
	});
	// The knot where the rope is tied, and the frayed end it keeps once the piñata is gone.
	marks += onAccent(s, () => {
		loop(s, ellipse(ROPE[0], ROPE[1], 3.4, 2.6, 10), 1.2);
		draw(s, [[ROPE[0] - 2, ROPE[1] + 2], [ROPE[0] - 4, ROPE[1] + 8]], 0.9);
	});
	draw(s, [ROPE, [ROPE[0], ROPE[1] + 13]], 1.3);
	for (const dx of [-1.6, 0, 1.6]) draw(s, [[ROPE[0], ROPE[1] + 12], [ROPE[0] + dx, ROPE[1] + 17]], 0.6);

	// A string of papel picado from the branch to the right edge, each flag with its cut holes.
	const string: P[] = [[150, 24], [180, 30], [210, 33], [240, 34]];
	draw(s, string, 0.9);
	const colours = [PINK, YELLOW, BLUE, GREEN, LILAC, PINK, YELLOW];
	for (let i = 0; i < 6; i++) {
		const t = (i + 0.5) / 6;
		const x = 150 + t * 90;
		const y = 24 + Math.sin(t * Math.PI * 0.55) * 10;
		const flag: P[] = [[x - 6, y], [x + 6, y + 1], [x + 6, y + 15], [x + 3, y + 13], [x, y + 16], [x - 3, y + 13], [x - 6, y + 15]];
		dab(s, flag, colours[i] ?? PINK);
		marks += onAccent(s, () => {
			loop(s, flag, 0.9);
			loop(s, ellipse(x, y + 6, 2, 2, 8), 0.6);
			draw(s, [[x - 3, y + 10], [x + 3, y + 10.5]], 0.6);
		});
	}
	return finish(s, '0 0 240 220', [trunk, branch], marks);
}

// The donkey, drawn in a 92 x 118 cell whose (40, 2) is the knot; `hits` adds cracks, and at four a hole shows a sweet.
function donkey(s: Sheet, ox: number, hits: number): string {
	const at = (pts: P[]) => move(pts, ox - 58, -28);
	const body = at(roundRect(72, 90, 126, 118, 8));
	const neck = at([[112, 92], [120, 70], [132, 66], [134, 76], [126, 94]]);
	const head = at(ellipse(136, 66, 10, 7.5, 18));
	const ears = [at([[128, 60], [124, 40], [131, 58]]), at([[136, 59], [140, 42], [141, 59]])];
	const legs = [78, 90, 106, 118].map((x) => at(roundRect(x - 3.5, 117, x + 3.5, 140, 2)));
	const hooves = [78, 90, 106, 118].map((x) => at(box(x - 3.5, 136, x + 3.5, 140)));
	const tail = at([[72, 96], [62, 100], [60, 112], [64, 104], [70, 102]]);
	let marks = '';
	draw(s, at([ROPE, [98, 90]]), 1.3);
	for (const leg of legs) dab(s, leg, PAPER);
	const stripes = [PINK, YELLOW, BLUE, GREEN];
	stripes.forEach((colour, i) => dab(s, at(box(72, 90 + i * 7, 126, 97 + i * 7)), colour));
	for (const part of [neck, head, ...ears]) dab(s, part, PINK);
	dab(s, tail, YELLOW);
	marks += onAccent(s, () => {
		loop(s, body, 1.6);
		for (const part of [neck, head, ...ears, tail]) loop(s, part, 1.2);
		for (const leg of legs) loop(s, leg, 1.1);
		for (const hoof of hooves) shade(s, hoof, -0.9, 1);
		// The crepe fringe: a scalloped edge under every stripe.
		for (let i = 1; i < 4; i++) {
			const y = 90 + i * 7;
			draw(s, at(Array.from({ length: 19 }, (_, k): P => [73 + k * 3, y + (k % 2 ? 1.6 : 0)])), 0.6);
		}
		for (let k = 0; k < 6; k++) draw(s, at([[122 + k * 1.6, 62], [123 + k * 1.6, 58]]), 0.5);
		dot(s, ox - 58 + 138, -28 + 64, 1.4);
		draw(s, at([[143, 68], [146, 69]]), 0.8);
		for (const x of [62, 64, 66]) draw(s, at([[x, 112], [x - 1, 122]]), 0.6);
	});
	// Cracks where the stick lands, on the front of the body.
	const cracks: P[][] = [
		[[124, 94], [118, 99], [121, 103], [115, 108]],
		[[126, 108], [119, 106], [114, 112], [108, 110]],
		[[112, 90], [110, 97], [104, 99], [101, 105]],
		[[120, 116], [116, 110], [110, 104], [104, 106], [98, 101]],
	];
	marks += onAccent(s, () => {
		for (const crack of cracks.slice(0, hits)) draw(s, at(crack), 1);
	});
	if (hits >= 4) {
		const hole = at(ellipse(115, 104, 6, 4.4, 14));
		marks += `<path fill="#2d2a24" d="${pathOf(hole, true)}"/>`;
		const sweet = at(ellipse(115, 104.5, 3, 2.2, 10));
		marks += `<path fill="${YELLOW}" d="${pathOf(sweet, true)}"/>`;
	}
	return marks;
}

// Five frames side by side, each the same donkey drawn from the same seed: no cracks, then one more crack per hit.
function pinata(): string {
	const frames = Array.from({ length: 5 }, (_, k) => {
		const s = sheet(8201);
		const cell = finish(s, '0 0 92 118', [], donkey(s, 0, k));
		return cell.replace('<svg ', `<svg x="${k * 92}" width="92" height="118" `);
	});
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 118">${frames.join('')}</svg>`;
}

// The sweets and the broken donkey on the grass, 120 x 40, its bottom on the grass line.
function sweets(): string {
	const s = sheet(8501);
	let marks = '';
	const wrapped: [number, number, string][] = [[12, 30, PINK], [30, 34, YELLOW], [52, 28, BLUE], [70, 35, GREEN], [96, 31, LILAC], [108, 36, PINK], [42, 37, LILAC], [84, 37, YELLOW]];
	for (const [x, y, c] of wrapped) {
		const middle = ellipse(x, y, 4, 2.6, 12);
		const ends = [[[x - 4, y], [x - 8, y - 3], [x - 8, y + 3]], [[x + 4, y], [x + 8, y - 3], [x + 8, y + 3]]] as P[][];
		for (const end of [middle, ...ends]) dab(s, end, c);
		marks += onAccent(s, () => {
			loop(s, middle, 0.9);
			for (const end of ends) loop(s, end, 0.8);
		});
	}
	// Two lollipops, sticks up.
	for (const [x, c] of [[24, YELLOW], [62, PINK]] as const) {
		const candy = ellipse(x, 18, 5, 5, 14);
		dab(s, candy, c);
		draw(s, [[x + 1, 23], [x + 4, 38]], 1);
		marks += onAccent(s, () => {
			loop(s, candy, 1);
			draw(s, arc(x, 18, 2.6, 2.6, 0, 300, 8), 0.6);
		});
	}
	// The donkey's head on the grass, and a piece of the fringed body.
	const head = ellipse(100, 22, 8, 6, 16);
	const ear: P[] = [[95, 17], [90, 4], [98, 16]];
	const piece: P[] = [[74, 18], [90, 16], [88, 28], [76, 30]];
	for (const part of [head, ear]) dab(s, part, PINK);
	dab(s, piece, YELLOW);
	marks += onAccent(s, () => {
		for (const part of [head, ear, piece]) loop(s, part, 1.1);
		dot(s, 103, 20, 1.2);
		draw(s, [[75, 23], [80, 24.5], [85, 22.5], [89, 24]], 0.6);
	});
	return finish(s, '0 0 120 40', [], marks);
}

// The girl, 80 x 160 from (150, 40): legs, dress, her head, the blindfold and two braids. Her arms are in `arms`.
function girl(): string {
	const s = sheet(8601);
	const at = (pts: P[]) => move(pts, -150, -40);
	const head = at(ellipse(186, 116, 11.5, 13, 28));
	const neck = at(box(182, 126, 190, 133));
	const dress = at([[176, 132], [196, 132], [204, 174], [168, 174]]);
	const legs = [180, 192].map((x) => at(roundRect(x - 3.4, 172, x + 3.4, 196, 2)));
	const shoes = [178, 194].map((x) => at(roundRect(x - 6, 194, x + 6, 200, 2.6)));
	const braids = [-1, 1].map((side) => at(Array.from({ length: 6 }, (_, i): P => [186 + side * (12 + i * 0.8), 116 + i * 5.4])));
	const ties = [-1, 1].map((side) => at(ellipse(186 + side * 16.4, 145, 2.6, 2, 8)));
	const blindfold = at([[174, 110], [198, 110], [198, 117], [174, 117]]);
	const tails: P[] = at([[174, 112], [164, 106], [162, 112], [174, 115], [165, 120], [168, 124]]);
	let marks = '';
	for (const leg of legs) dab(s, leg, SKIN);
	dab(s, neck, SKIN);
	dab(s, head, SKIN);
	dab(s, dress, DRESS);
	for (const shoe of shoes) dab(s, shoe, RED);
	dab(s, blindfold, RED);
	dab(s, tails, RED);
	for (const tie of ties) dab(s, tie, YELLOW);
	marks += onAccent(s, () => {
		for (const leg of legs) loop(s, leg, 1.2);
		for (const shoe of shoes) loop(s, shoe, 1.2);
		loop(s, dress, 1.5);
		draw(s, at([[172, 166], [200, 166]]), 0.6);
		loop(s, head, 1.5);
		loop(s, blindfold, 1.1);
		loop(s, tails, 0.9);
		// The nose, and an open, excited mouth.
		draw(s, at([[186.5, 119], [185, 122], [187.5, 122.5]]), 0.9);
		loop(s, at(ellipse(186, 126, 3, 2, 10)), 0.9);
		for (const tie of ties) loop(s, tie, 0.8);
	});
	// The braids: a parting, then plaits down each side.
	const hair: P[] = at([...arc(186, 114, 12.5, 14.5, 190, 350, 18)]);
	dab(s, hair, '#3b302a');
	marks += `<path fill="#2d2a24" d="${pathOf(hair, true)}"/>`;
	for (const braid of braids) {
		braid.forEach(([x, y]) => (marks += `<path fill="#2d2a24" d="${pathOf(ellipse(x, y, 3.2, 3, 10), true)}"/>`));
	}
	// Outlined in the page's ink, so the black hair still shows on a dark page.
	const edges = sheet(8651);
	loop(edges, hair, 0.9);
	for (const braid of braids) for (const [x, y] of braid) loop(edges, ellipse(x, y, 3.4, 3.2, 10), 0.6);
	marks += `<path class="i" d="${edges.ink}"/>`;
	marks += onAccent(s, () => draw(s, at([[186, 101], [186, 108]]), 0.7));
	return finish(s, '0 0 80 160', [], marks);
}

// Her arms and the stick, 80 x 110 from (150, 40), held up behind her right side; it turns about her shoulders.
function arms(): string {
	const s = sheet(8701);
	const at = (pts: P[]) => move(pts, -150, -40);
	const stick = at(band([[196, 144], [220, 64]], 4.4));
	const armL = at(band([[176, 136], [188, 140], [199, 133]], 5.4));
	const armR = at(band([[196, 135], [204, 131], [202, 123]], 5.4));
	const hands = [at(ellipse(199, 133, 3.6, 3.6, 10)), at(ellipse(202, 123, 3.6, 3.6, 10))];
	dab(s, stick, STICK);
	for (const arm of [armL, armR]) dab(s, arm, SKIN);
	for (const hand of hands) dab(s, hand, SKIN);
	const marks = onAccent(s, () => {
		loop(s, stick, 1.2);
		// Ribbon wound round the top of the stick.
		for (let t = 0.45; t < 0.95; t += 0.1) {
			const x = 196 + (220 - 196) * t;
			const y = 144 + (64 - 144) * t;
			draw(s, at([[x - 2.4, y + 1.2], [x + 2.4, y - 2]]), 0.8);
		}
		for (const arm of [armL, armR]) loop(s, arm, 1.1);
		for (const hand of hands) loop(s, hand, 1);
	});
	const ribbon = at([[217, 74], [224, 68], [229, 76], [221, 76]]);
	dab(s, ribbon, PINK);
	return finish(s, '0 0 80 110', [], marks + onAccent(s, () => loop(s, ribbon, 0.8)));
}

write('el-pinata-garden', garden());
write('el-pinata-donkey', pinata());
write('el-pinata-sweets', sweets());
write('el-pinata-girl', girl());
write('el-pinata-arms', arms());
