// The pelican on a dock for the Pages catch-all round: the jetty and its post, the pelican in three poses, its pouch, and the things on the planks.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-catchall-r6-pelican.ts
import { YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { RED, box, finish, wave } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const CREAM = '#fbf3e2';
const WOOD = '#c9a06a';
const BILL = '#f2b45a';
const POUCH = '#f7c4a6';
const GREY = '#9a948a';
const LEATHER = '#a87a52';
const SILVER = '#a9c6dc';

let s: Sheet = sheet(1);
let ox = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

/** One opaque piece in dark ink: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.4) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

const turn = (pts: P[], about: P, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	const [c, n] = [Math.cos(a), Math.sin(a)];
	return pts.map(([x, y]) => [about[0] + (x - about[0]) * c - (y - about[1]) * n, about[1] + (x - about[0]) * n + (y - about[1]) * c] as P);
};

// The scene is 200 x 116: the planks' top at y 78 from x 0 to 130, the pelican's post at x 152 to 164, its top at y 70.
const DECK = 78;
{
	s = sheet(31101);
	out = '';
	ox = 0;
	for (const [x0, x1] of [[10, 17], [62, 69], [114, 121]] as const) {
		const post = box(x0, DECK + 7, x1, 108);
		piece(post, WOOD, () => hatchIn(box(x0 + 3, DECK + 8, x1, 106), -0.9, 1.6), 1.3);
	}
	const edge: P[] = [[0, DECK], [130, DECK], [130, DECK + 8], [0, DECK + 8]];
	piece(edge, WOOD, () => {
		for (let x = 18; x < 130; x += 22) ink([[x, DECK + 0.6], [x + 0.4, DECK + 7.4]], 0.8);
		hatchIn(box(0, DECK + 4.5, 130, DECK + 8), 0.3, 1.8);
		for (const x of [6, 28, 50, 72, 94, 116]) for (const dx of [0, 3]) ink(arc(x + dx, DECK + 4, 0.5, 0.5, 0, 360, 6), 0.6);
	});
	const perch = box(152, 72, 164, 110);
	piece(perch, WOOD, () => {
		hatchIn(box(158, 74, 164, 108), -0.9, 1.5);
		for (const y of [80, 84]) ink([[152, y], [164, y + 1]], 0.9);
	}, 1.4);
	piece(ellipse(158, 72, 6, 2.2, 16), '#dcb98a', () => ink(arc(158, 72, 3, 1, 0, 300, 8), 0.6), 1.2);
	for (const [y, from, to, h] of [[99, 0, 200, 1.1], [106, 6, 192, 1], [113, 18, 180, 0.9]] as const) draw(s, wave(from, to, y, h, 16), 1);
	for (const x of [13, 65, 117, 158]) draw(s, arc(x + 0.5, 99.5, 7, 1.6, 200, 340, 8), 0.8);
	write('pages-catchall3-scene', finish(s, '0 0 200 116', [], out));
}

// The pelican, three poses side by side in 96 x 72 cells, drawn 12 in from the left: bill shut, bill open, coughing. It faces left; its feet stand on y 70.
const HINGE: P = [38, 20];
const long = (pts: P[]): P[] => pts.map(([x, y]) => [HINGE[0] - (HINGE[0] - x) * 1.3, y] as P);
function pelican(pose: 'shut' | 'open' | 'cough') {
	// Legs and webbed feet.
	for (const x of [42, 51]) {
		piece([[x - 1.4, 60], [x + 1.4, 60], [x + 1.2, 69], [x - 1.2, 69]], BILL, () => {}, 1);
		piece([[x - 5, 70.5], [x - 1, 67.5], [x + 1.5, 67.5], [x + 4, 70.5]], BILL, () => ink([[x - 1.5, 70], [x - 0.2, 68.2]], 0.5), 1);
	}
	// The tail and the folded wing with its grey tips, behind the body.
	piece([[64, 48], [82, 56], [80, 61], [62, 58]], CREAM, () => ink([[66, 53], [79, 58]], 0.6), 1.2);
	const body = ellipse(50, 50, 22, 13, 30);
	piece(body, CREAM, () => hatchIn([[34, 56], [66, 56], [60, 62], [40, 62]], -0.9, 1.8));
	const wing: P[] = [[40, 44], [54, 40], [70, 44], [80, 52], [66, 56], [48, 54]];
	piece(wing, CREAM, () => {
		for (const [a, b] of [[[50, 46], [66, 49]], [[48, 50], [64, 52]]] as [P, P][]) ink([a, b], 0.7);
	}, 1.2);
	const tips: P[] = [[64, 47], [80, 52], [66, 56], [70, 52]];
	piece(tips, GREY, () => ink([[68, 50], [78, 52]], 0.6), 1.1);
	// The neck, an S from the chest up to the head.
	const neck: P[] = [[30, 47], [27, 38], [31, 30], [38, 24], [48, 22], [52, 28], [46, 34], [42, 42], [42, 46]];
	const ruffled = pose === 'cough';
	piece(neck, CREAM, () => {
		if (ruffled) for (const [x, y] of [[29, 38], [30, 32], [44, 36]] as P[]) ink([[x, y], [x - 2.4, y - 1.2], [x - 0.4, y - 2]], 0.7);
		else ink([[34, 30], [38, 36]], 0.5);
	});
	// The pouch hangs under the bill: drawn behind, and again in front of what it holds.
	// The head, with a small crest.
	piece(ellipse(45, 17, 9, 8, 22), CREAM, () => {
		ink([[51, 11], [56, 8], [54, 12], [58, 11]], 0.8);
		if (pose === 'cough') {
			ink([[43, 13], [46, 15], [43, 17]], 1);
			for (const [x, y] of [[54, 22], [56, 18]] as P[]) ink([[x, y], [x + 3, y - 1]], 0.7);
		} else {
			out += part(s, () => {
				fill(ellipse(45, 15, 2.4, 2.4, 12), YELLOW);
				ring(ellipse(45, 15, 2.4, 2.4, 12), 0.7);
			});
			s.ink += pathOf(at(ellipse(45.4, 15, 1, 1.1, 8)), true);
		}
	});
	// The lower bill, then the upper one, which lifts about the hinge.
	const lower: P[] = long([HINGE, [37, 23.5], [6, 24.5], [2.5, 23.8], [6, 22]]);
	piece(lower, BILL, () => {}, 1.2);
	const upper: P[] = long([[41, 14], HINGE, [6, 22], [2, 22.6], [0.6, 21], [1.6, 18.6], [6, 18], [36, 14.5]]);
	const lift = { shut: 0, open: 22, cough: 30 }[pose];
	const bill = turn(upper, HINGE, lift);
	piece(bill, BILL, () => {
		ink(turn(long([[35, 16.4], [7, 19.6]]), HINGE, lift), 0.6);
		ink(turn(long([[1.6, 18.6], [0.4, 21.4], [3, 22.6]]), HINGE, lift), 0.9);
	}, 1.2);
}
{
	s = sheet(31201);
	out = '';
	(['shut', 'open', 'cough'] as const).forEach((pose, i) => {
		ox = i * 96 + 12;
		pelican(pose);
	});
	write('pages-catchall3-bird', finish(s, '0 0 288 72', [], out));
}

// The pouch, 52 x 22 from the cell's (0, 22), hung from the lower bill: its back opaque, its front a thin skin over what it holds.
const POUCH_SHAPE: P[] = [[6, 24], [48, 23.5], [50, 26], [46.5, 34], [36, 41.5], [20, 43], [10, 39], [5, 31]];
{
	s = sheet(31301);
	out = '';
	ox = 0;
	piece(POUCH_SHAPE, POUCH, () => hatchIn([[12, 39], [44, 35], [35, 41], [20, 42.5]], -0.9, 1.8), 1.2);
	write('pages-catchall3-pouch', finish(s, '0 22 52 22', [], out));
}
{
	s = sheet(31331);
	out = part(s, () => {
		s.wash += `<path fill="${POUCH}" opacity=".3" d="${pathOf(POUCH_SHAPE, true)}"/>`;
		draw(s, POUCH_SHAPE.slice(1).concat([[6, 24]]), 1.3);
		for (const [a, b] of [[[11, 34], [14, 39]], [[46, 28], [45, 32]]] as [P, P][]) ink([a, b], 0.5);
	});
	write('pages-catchall3-skin', finish(s, '0 22 52 22', [], out));
}

// The things on the planks, five 24 x 20 cells: a fish, a boot, a crab, an alarm clock, and a tangle of net for anything else.
function fish() {
	const body: P[] = [...arc(11, 11, 9, 4.6, 90, 270, 12), [18, 8.5], [22, 5.5], [23, 7], [21, 11], [23, 15], [22, 16.5], [18, 13.5]];
	piece(body, SILVER, () => {
		for (const x of [9, 12, 15]) ink([[x, 7], [x + 1.4, 10]], 0.6);
		ink(arc(6, 11, 2.2, 3.6, -50, 50, 6), 0.7);
		ink([[4, 13], [6, 13.2]], 0.6);
		s.ink += pathOf(at(ellipse(4.6, 9.6, 0.9, 1, 8)), true);
	}, 1.2);
}
function boot() {
	const shape: P[] = [[6, 2], [14, 2], [14.5, 11], [20, 12.5], [22.5, 15], [22.5, 18.5], [4, 18.5], [5, 11]];
	piece(shape, LEATHER, () => {
		ink([[4.4, 16], [22.5, 16]], 0.9);
		for (const y of [5, 8, 11]) ink([[6.5, y], [13.5, y + 1.6]], 0.6);
		ink([[6, 3.8], [14, 3.8]], 0.6);
		ink(arc(19, 14, 1.5, 1, 0, 360, 8), 0.6);
	}, 1.2);
}
function crab() {
	for (const side of [-1, 1]) {
		for (const k of [0, 1, 2]) ink([[12 + side * 5, 14 + k], [12 + side * (8 + k * 1.2), 17 + k * 0.6], [12 + side * (9.4 + k), 19]], 0.8);
		const claw: P[] = [[12 + side * 6, 10], [12 + side * 9, 6], [12 + side * 11.5, 3], [12 + side * 9.5, 5.5], [12 + side * 11.5, 6.5], [12 + side * 9.5, 8.5], [12 + side * 7.5, 11.5]];
		piece(claw, RED, () => {}, 1);
	}
	piece(ellipse(12, 13, 7.5, 4.6, 20), RED, () => {
		ink(arc(12, 13, 4, 2, 200, 340, 8), 0.6);
		for (const x of [10, 14]) ink([[x, 9], [x, 6.5]], 0.8);
	}, 1.2);
	for (const x of [10, 14]) out += part(s, () => {
		fill(ellipse(x, 6, 1.3, 1.3, 10), CREAM);
		ring(ellipse(x, 6, 1.3, 1.3, 10), 0.6);
	});
}
function clock() {
	for (const x of [6.5, 17.5]) piece(arc(x, 5.6, 3.4, 3, 180, 360, 8), YELLOW, () => {}, 1);
	ink([[12, 2.5], [12, 4.4]], 1);
	ink([[10.5, 2.4], [13.5, 2.4]], 1);
	for (const [a, b] of [[[8, 16.5], [6, 19.5]], [[16, 16.5], [18, 19.5]]] as [P, P][]) ink([a, b], 1.2);
	piece(ellipse(12, 11.4, 7.4, 7, 22), YELLOW, () => {
		out += part(s, () => {
			fill(ellipse(12, 11.4, 5.2, 5, 20), CREAM);
			ring(ellipse(12, 11.4, 5.2, 5, 20), 0.6);
			ink([[12, 11.4], [12, 7.8]], 0.9);
			ink([[12, 11.4], [14.6, 12.6]], 0.9);
			for (const [x, y] of [[12, 7], [16.3, 11.4], [12, 15.8], [7.7, 11.4]] as P[]) ink([[x, y], [x + 0.3, y + 0.3]], 0.6);
		});
	}, 1.3);
}
function tangle() {
	const lump: P[] = [[3, 17], [2, 11], [6, 6], [11, 4], [17, 5], [21, 9], [22, 15], [19, 18.5], [8, 19]];
	piece(lump, '#d8cbb0', () => {
		for (let k = 0; k < 5; k++) ink([[4 + k * 4, 5 + (k % 2)], [1 + k * 4.4, 18.5]], 0.5);
		for (let k = 0; k < 4; k++) ink([[2.5, 8 + k * 3], [21.5, 7 + k * 3.4]], 0.5);
	}, 1.2);
	out += part(s, () => {
		fill(ellipse(17, 6, 3.2, 2.6, 12), RED);
		ring(ellipse(17, 6, 3.2, 2.6, 12), 0.8);
		ink([[14, 6], [20, 6]], 0.6);
	});
}
{
	s = sheet(31401);
	out = '';
	[fish, boot, crab, clock, tangle].forEach((thing, i) => {
		ox = i * 24;
		thing();
	});
	write('pages-catchall3-things', finish(s, '0 0 120 20', [], out));
}

