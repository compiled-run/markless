// Turnout, for the Shared "calculate it once" take: a village hall polling station on the day the town votes for its mascot, the town hall's results board across the square, the clerk's clipboard and a queue of voters.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const TAN = '#e6c48f';
const ORANGE = '#f4a259';
const TEAL = '#7cc4b8';
const LILAC = '#b9a6dc';
const STONE = '#d9d2c3';
const BRASS = '#e7bb55';

const shift = (pts: P[], dx: number, dy: number): P[] => pts.map(([x, y]) => [x + dx, y + dy]);

// A wash with nothing to lift onto it, for use inside a voter's list of marks.
function fill(s: Sheet, poly: P[], colour: string): string {
	dab(s, poly, colour);
	return '';
}

// A folded ballot paper, 12 x 8, its fold across the middle.
function ballot(s: Sheet, x: number, y: number, tilt = 0): string {
	const c = Math.cos(tilt);
	const n = Math.sin(tilt);
	const at = (u: number, v: number): P => [x + u * c - v * n, y + u * n + v * c];
	const paper = [at(-6, -4), at(6, -4), at(6, 4), at(-6, 4)];
	dab(s, paper, CREAM);
	return onAccent(s, () => {
		loop(s, paper, 1);
		draw(s, [at(-6, 0.3), at(6, -0.3)], 0.6);
	});
}

// 240 x 330: the square and the town hall above, the hall's polling station below; the clerk and her desk, the booths, the table under the ballot box.
function hall(): string {
	const s = sheet(8101);
	const marks: string[] = [];
	const paper: P[][] = [];

	// The sky: a few clouds and birds.
	draw(s, [[10, 14], [22, 10], [34, 13]], 0.8);
	draw(s, [[206, 8], [220, 5], [236, 9]], 0.8);
	for (const [x, y] of [[24, 30], [32, 26], [216, 24]] as P[]) draw(s, [[x - 3, y], [x, y + 2], [x + 3, y]], 0.7);

	// The town hall: a pediment, an entablature, four columns and the steps.
	const pediment: P[] = [[32, 34], [120, 8], [208, 34]];
	paper.push(pediment, box(36, 34, 204, 112));
	dab(s, pediment, STONE);
	marks.push(onAccent(s, () => {
		loop(s, pediment, 1.6);
		loop(s, ellipse(120, 24, 6, 6, 18), 1);
		draw(s, [[120, 24], [120, 20]], 0.8);
		draw(s, [[120, 24], [123, 25]], 0.8);
	}));
	loop(s, box(32, 34, 208, 42), 1.5);
	for (const x of [50, 80, 160, 190]) {
		loop(s, box(x - 5, 42, x + 5, 112), 1.3);
		draw(s, [[x - 2, 46], [x - 2, 108]], 0.5);
		draw(s, [[x + 2, 46], [x + 2, 108]], 0.5);
	}
	draw(s, [[36, 42], [36, 112]], 1.3);
	draw(s, [[204, 42], [204, 112]], 1.3);
	shade(s, box(196, 44, 204, 112), -0.9, 2.6);
	for (const [y, inset] of [[112, 28], [117, 22], [122, 16]] as [number, number][]) loop(s, box(inset, y, 240 - inset, y + 5), 1.1);
	// Bunting from the lamppost to the tree.
	const flags = Array.from({ length: 9 }, (_, i) => {
		const x = 22 + i * 24;
		const y = 50 + Math.sin((i / 8) * Math.PI) * 10;
		return [[x - 5, y - 1], [x + 5, y + 0.5], [x, y + 9]] as P[];
	});
	flags.forEach((flag, i) => dab(s, flag, [PINK, YELLOW, TEAL][i % 3] ?? PINK));
	marks.push(onAccent(s, () => flags.forEach((flag) => loop(s, flag, 0.8))));
	draw(s, Array.from({ length: 25 }, (_, i) => [16 + i * 8.6, 48 + Math.sin((i / 24) * Math.PI) * 11] as P), 0.7);
	// The lamppost and the tree on the square.
	loop(s, box(14, 44, 18, 127), 1.2);
	const lamp: P[] = [[10, 34], [22, 34], [20, 44], [12, 44]];
	dab(s, lamp, YELLOW);
	marks.push(onAccent(s, () => loop(s, lamp, 1.1)));
	draw(s, [[9, 33], [16, 28], [23, 33]], 1);
	const crown = [ellipse(226, 66, 16, 20, 20), ellipse(214, 80, 10, 12, 16)];
	for (const c of crown) dab(s, c, GREEN);
	marks.push(onAccent(s, () => crown.forEach((c) => loop(s, c, 1.1))));
	loop(s, [[222, 84], [228, 84], [229, 127], [221, 127]], 1.2);
	draw(s, [[0, 127], [240, 127]], 1.5);
	for (let x = 4; x < 236; x += 12) draw(s, arc(x + 5, 131, 5, 2, 200, 340, 6), 0.6);

	// The village hall, cut away: its eave, the back wall and the floor.
	const eave: P[] = [[0, 138], [240, 138], [240, 146], [0, 146]];
	dab(s, eave, TAN);
	marks.push(onAccent(s, () => {
		loop(s, eave, 1.5);
		for (let x = 12; x < 240; x += 24) draw(s, [[x, 139], [x + 3, 145]], 0.6);
	}));
	draw(s, [[0, 318], [240, 318]], 1.7);
	for (let x = 0; x < 240; x += 20) draw(s, [[x + 4, 322], [x + 18, 322]], 0.6);
	for (let x = 10; x < 240; x += 30) draw(s, [[x, 326], [x + 16, 326]], 0.6);
	// A window in the back wall, the square's lamppost seen through it.
	const pane = box(16, 160, 66, 200);
	dab(s, pane, BLUE);
	marks.push(onAccent(s, () => {
		loop(s, pane, 1.4);
		draw(s, [[41, 160], [41, 200]], 1);
		draw(s, [[16, 180], [66, 180]], 1);
		draw(s, [[20, 176], [28, 166]], 0.6);
		draw(s, [[45, 196], [53, 186]], 0.6);
	}));
	loop(s, box(12, 200, 70, 204), 1.2);

	// The sign over the room: an arrow and a ballot going into a box.
	const sign = box(84, 152, 156, 168);
	dab(s, sign, BLUE);
	marks.push(onAccent(s, () => {
		loop(s, sign, 1.2);
		loop(s, box(126, 159, 140, 166), 0.9);
		draw(s, [[130, 159.5], [136, 159.5]], 1.2);
		loop(s, [[129, 152.5], [137, 152.5], [137, 157.5], [129, 157.5]], 0.8);
		draw(s, [[92, 160], [116, 160]], 1.2);
		draw(s, [[110, 155.5], [116, 160], [110, 164.5]], 1.2);
	}));
	draw(s, [[94, 146], [94, 152]], 0.8);
	draw(s, [[146, 146], [146, 152]], 0.8);

	// Two booths against the back wall: a shelf at waist height, screens round three sides, a pencil on a string.
	for (const x0 of [142, 192]) {
		const back = box(x0 + 4, 194, x0 + 40, 234);
		dab(s, back, STONE);
		marks.push(onAccent(s, () => loop(s, back, 1.1)));
		loop(s, box(x0, 188, x0 + 4, 236), 1.2);
		loop(s, box(x0 + 40, 188, x0 + 44, 236), 1.2);
		loop(s, box(x0 - 2, 234, x0 + 46, 238), 1.2);
		draw(s, [[x0 + 30, 238], [x0 + 31, 250]], 0.6);
		draw(s, [[x0 + 30.5, 250], [x0 + 32, 258]], 1.4);
		for (const x of [x0 + 2, x0 + 42]) draw(s, [[x, 238], [x, 318]], 1.1);
	}

	// The clerk, seated behind her desk: grey bob, glasses, a lilac cardigan. The clipboard she holds is drawn on its own.
	const skin = '#e3b98f';
	const head = ellipse(31, 224, 9, 10.5, 24);
	const body: P[] = [[12, 280], [14, 244], [24, 238], [38, 238], [48, 244], [50, 280]];
	dab(s, body, LILAC);
	dab(s, head, skin);
	dab(s, [[21, 228], [20, 218], [24, 212], [31, 210], [38, 212], [42, 218], [41, 228], [39, 218], [31, 216], [23, 218]], '#d6d0c6');
	dab(s, box(28, 232, 34, 239), skin);
	paper.push(body, head);
	marks.push(onAccent(s, () => {
		loop(s, body, 1.4);
		draw(s, [[31, 240], [31, 280]], 0.7);
		loop(s, head, 1.3);
		// The bob: a fringe and straight sides to the jaw, grey so outline only.
		draw(s, [[21, 228], [20, 218], [24, 212], [31, 210], [38, 212], [42, 218], [41, 228]], 1.2);
		draw(s, [[23, 218], [31, 216], [39, 218]], 0.9);
		for (const x of [22, 40]) draw(s, [[x, 220], [x, 230]], 0.7);
		loop(s, ellipse(27, 223, 3.2, 2.8, 12), 0.8);
		loop(s, ellipse(35, 223, 3.2, 2.8, 12), 0.8);
		draw(s, [[30.2, 222.6], [31.8, 222.6]], 0.7);
		dot(s, 27, 223.4, 0.9);
		dot(s, 35, 223.4, 0.9);
		draw(s, arc(31, 228, 3.4, 2.2, 20, 160, 6), 0.9);
	}));
	// Her desk, a cloth over it to the floor.
	const desk: P[] = [[0, 276], [62, 276], [64, 318], [0, 318]];
	dab(s, desk, TEAL);
	paper.push(desk);
	marks.push(onAccent(s, () => {
		loop(s, desk, 1.5);
		for (const x of [14, 30, 46]) draw(s, [[x, 282], [x + 1, 316]], 0.6);
	}));

	// The little table under the ballot box.
	const table = box(64, 280, 114, 285);
	dab(s, table, TAN);
	marks.push(onAccent(s, () => loop(s, table, 1.3)));
	for (const x of [68, 110]) loop(s, box(x - 1.5, 285, x + 1.5, 318), 1.1);
	draw(s, [[68, 304], [110, 304]], 0.8);

	return finish(s, '0 0 240 330', paper, marks.join(''));
}

// 132 x 80: the results board on two legs: a blue header strip, a cream face, the bar's empty track.
function board(): string {
	const s = sheet(8201);
	const face = box(2, 2, 130, 58);
	const header = box(2, 2, 130, 16);
	dab(s, header, BLUE);
	const marks = onAccent(s, () => {
		loop(s, face, 1.6);
		draw(s, [[2, 16], [130, 16]], 1.1);
		loop(s, roundRect(12, 44, 120, 53, 3), 1.1);
		for (let p = 1; p < 4; p++) draw(s, [[12 + p * 27, 53], [12 + p * 27, 56]], 0.7);
	});
	for (const x of [20, 112]) loop(s, box(x - 2, 58, x + 2, 80), 1.2);
	return finish(s, '0 0 132 80', [face, box(18, 58, 22, 80), box(110, 58, 114, 80)], `<path fill="${CREAM}" d="M2 16H130V58H2Z"/>${marks}`);
}

// 8 x 8: one tile of the bar's fill, hatched pink.
function bar(): string {
	const s = sheet(8301);
	const marks = onAccent(s, () => {
		draw(s, [[1, 7], [5, 1]], 0.8);
		draw(s, [[5, 7], [9, 1]], 0.8);
	});
	return finish(s, '0 0 8 8', [], `<path fill="${PINK}" d="M0 0H8V8H0Z"/>${marks}`);
}

// 56 x 70: the clipboard, its brass clip, the clerk's hands at its edges, and a line ruled under her tally.
function clipboard(): string {
	const s = sheet(8401);
	const board = roundRect(4, 4, 52, 68, 3);
	const sheetOf = box(7, 10, 49, 66);
	const clip = roundRect(18, 1, 38, 9, 2);
	dab(s, board, TAN);
	dab(s, clip, BRASS);
	const hands = [roundRect(0, 30, 7, 44, 3), roundRect(49, 30, 56, 44, 3)];
	for (const h of hands) dab(s, h, '#e3b98f');
	const marks = onAccent(s, () => {
		loop(s, board, 1.4);
		loop(s, sheetOf, 0.9);
		loop(s, clip, 1.1);
		draw(s, [[11, 30], [45, 30]], 0.6);
		for (const h of hands) loop(s, h, 1);
	});
	return finish(s, '0 0 56 70', [board], `<path fill="${CREAM}" d="M7 10H49V66H7Z"/>${marks}`);
}

// 40 x 14 a frame, 13 frames down: the clerk's tally of ballots in the box, five-bar gates.
function tally(): string {
	const s = sheet(8501);
	for (let n = 0; n <= 12; n++) {
		const y = n * 14;
		for (let i = 0; i < n; i++) {
			const gate = Math.floor(i / 5);
			const k = i % 5;
			const x = 4 + gate * 13 + k * 2.6;
			if (k < 4) draw(s, [[x, y + 3], [x + 0.4, y + 11]], 0.9);
			else draw(s, [[x - 11, y + 9], [x + 1, y + 4]], 0.9);
		}
	}
	const marks = onAccent(s, () => undefined);
	return finish(s, '0 0 40 182', [], marks).replace('class="i"', 'class="oa"');
}

// 42 x 44: the clear ballot box, its lid and slot; drawn as lines only, so the pile shows through.
function ballotBox(): string {
	const s = sheet(8601);
	const lid = box(1, 2, 41, 9);
	dab(s, lid, BLUE);
	const marks = onAccent(s, () => {
		loop(s, lid, 1.3);
		loop(s, roundRect(13, 4, 29, 6.5, 1), 1);
	});
	loop(s, box(2, 9, 40, 42), 1.4);
	draw(s, [[6, 13], [6, 38]], 0.5);
	draw(s, [[35, 12], [36, 22]], 0.5);
	loop(s, box(15, 20, 27, 28), 0.7);
	draw(s, [[18, 24], [24, 24]], 0.6);
	return finish(s, '0 0 42 44', [], marks);
}

// 36 x 8: one layer of folded ballots lying in the box.
function pile(): string {
	const s = sheet(8701);
	const marks = [ballot(s, 7, 4.4, 0.06), ballot(s, 18.5, 3.8, -0.08), ballot(s, 29.5, 4.2, 0.1)];
	return finish(s, '0 0 36 8', [], marks.join(''));
}

// 14 x 10: the ballot the front voter holds out.
function held(): string {
	const s = sheet(8801);
	return finish(s, '0 0 14 10', [], ballot(s, 7, 5));
}

interface Voter {
	skin: string;
	top: string;
	seated?: boolean;
	draw: (s: Sheet, at: (pts: P[]) => P[], cx: number, cy: number) => string[];
}

// One person in a 32 x 92 frame, feet on its bottom edge, the left hand at (4, 52).
function person(s: Sheet, v: Voter, ox: number, oy: number, holding: boolean): string {
	const at = (pts: P[]) => shift(pts, ox, oy);
	const marks: string[] = [];
	const cy = v.seated ? 36 : 14;
	const head = at(ellipse(16, cy, 6.5, 7.5, 20));
	const torso = at(v.seated ? [[8, 70], [9, 48], [12, 46], [20, 46], [23, 48], [24, 70]] : [[8, 54], [8, 27], [12, 24], [20, 24], [24, 27], [24, 54]]);
	const top = v.seated ? 46 : 24;
	const armL = at([[8, top + 2], [11, top + 4], [6, 50], [2.5, 49]]);
	const armR = at([[24, top + 2], [21, top + 4], [26, 50], [29.5, 49]]);
	dab(s, torso, v.top);
	dab(s, armL, v.top);
	dab(s, armR, v.top);
	for (const part of [head, at(ellipse(4, 52, 2.4, 2.4, 10)), at(ellipse(28, 52, 2.4, 2.4, 10)), at(box(14, cy + 6, 18, top + 1))]) dab(s, part, v.skin);
	marks.push(
		onAccent(s, () => {
			loop(s, torso, 1.1);
			loop(s, armL, 0.9);
			loop(s, armR, 0.9);
			loop(s, head, 1.1);
			loop(s, at(ellipse(4, 52, 2.4, 2.4, 10)), 0.8);
			loop(s, at(ellipse(28, 52, 2.4, 2.4, 10)), 0.8);
			const [x, y] = at([[16, cy]])[0] ?? [0, 0];
			dot(s, x - 2.4, y - 0.6, 0.7);
			dot(s, x + 2.4, y - 0.6, 0.7);
			draw(s, arc(x, y + 2.4, 2.4, 1.4, 20, 160, 6), 0.7);
		}),
	);
	marks.push(...v.draw(s, at, ox, oy));
	if (holding) {
		const [hx, hy] = at([[4, 52]])[0] ?? [0, 0];
		marks.push(ballot(s, hx + 2.5, hy - 1, -0.15));
	}
	return marks.join('');
}

const legs = (s: Sheet, at: (pts: P[]) => P[], colour: string, from = 54, shoe = '#2d2a24'): string[] => {
	const left = at([[10, from], [15.5, from], [15, 88], [10.5, 88]]);
	const right = at([[16.5, from], [22, from], [21.5, 88], [17, 88]]);
	dab(s, left, colour);
	dab(s, right, colour);
	return [
		onAccent(s, () => {
			loop(s, left, 1);
			loop(s, right, 1);
		}),
		`<path fill="${shoe}" d="${[at([[9, 88], [16, 88], [16, 92], [8, 92]]), at([[16.5, 88], [23.5, 88], [24, 92], [16.5, 92]])].map((p) => 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z').join('')}"/>`,
	];
};

const VOTERS: Voter[] = [
	// A student, high-top curls, a yellow hoodie, his skateboard under his arm.
	{
		skin: '#7a4a2e',
		top: YELLOW,
		draw: (s, at) => [
			...legs(s, at, BLUE),
			fill(s, at(ellipse(16, 5, 7.5, 4, 14)), '#5a4334'),
			onAccent(s, () => {
				for (let i = 0; i < 6; i++) loop(s, at(ellipse(11 + i * 2, 5 - (i % 2), 2.4, 2.4, 8)), 0.8);
				draw(s, at([[12, 30], [16, 34], [20, 30]]), 0.7);
			}),
			(() => {
				const deck = at(roundRect(26, 22, 31, 58, 2.4));
				dab(s, deck, RED);
				return onAccent(s, () => {
					loop(s, deck, 1);
					for (const y of [26, 54]) loop(s, at(ellipse(31.5, y, 1.2, 1.8, 8)), 0.7);
				});
			})(),
		],
	},
	// A grandmother: a grey bun, a pink cardigan, a skirt and her walking frame.
	{
		skin: '#efc9a6',
		top: PINK,
		draw: (s, at) => {
			const skirt = at([[8, 52], [24, 52], [26, 74], [6, 74]]);
			dab(s, skirt, BLUE);
			dab(s, at([[10, 12], [11, 7], [16, 5.5], [21, 7], [22, 12], [16, 9]]), '#d6d0c6');
			dab(s, at(ellipse(16, 4.5, 3.4, 2.6, 12)), '#d6d0c6');
			return [
				...legs(s, at, '#efc9a6', 74),
				onAccent(s, () => {
					loop(s, skirt, 1);
					draw(s, at([[10, 12], [11, 7], [16, 5.5], [21, 7], [22, 12]]), 0.9);
				}),
				onAccent(s, () => loop(s, at(ellipse(16, 4.5, 3.4, 2.6, 12)), 0.9)),
				(() => {
					draw(s, at([[2, 52], [2, 90]]), 1.1);
					draw(s, at([[30, 52], [30, 90]]), 1.1);
					draw(s, at([[2, 52], [30, 52]]), 1.1);
					draw(s, at([[2, 70], [30, 70]]), 0.9);
					for (const x of [2, 30]) loop(s, at(ellipse(x, 90, 1.8, 1.8, 8)), 0.8);
					return '';
				})(),
			];
		},
	},
	// A man in a wheelchair: an orange turban, a full beard, a green jumper.
	{
		skin: '#a8714b',
		top: GREEN,
		seated: true,
		draw: (s, at) => {
			const turban = at([[9, 33], [9, 28], [12, 24], [16, 23], [20, 24], [23, 28], [23, 33], [16, 30]]);
			const lap = at([[8, 68], [24, 68], [25, 76], [7, 76]]);
			const shinL = at([[9, 76], [14, 76], [14, 86], [9, 86]]);
			const shinR = at([[18, 76], [23, 76], [23, 86], [18, 86]]);
			dab(s, turban, ORANGE);
			for (const p of [lap, shinL, shinR]) dab(s, p, BLUE);
			return [
				onAccent(s, () => {
					loop(s, turban, 1);
					draw(s, at([[10, 30], [16, 25], [22, 30]]), 0.6);
					draw(s, at([[10, 38], [11, 44], [16, 46.5], [21, 44], [22, 38]]), 0.9);
					shade(s, at([[11, 39], [21, 39], [20, 44], [16, 46], [12, 44]]), 1.3, 1.3);
					loop(s, lap, 1);
					loop(s, shinL, 0.9);
					loop(s, shinR, 0.9);
				}),
				`<path fill="#2d2a24" d="${[at([[8, 86], [15, 86], [15, 89], [8, 89]]), at([[17, 86], [24, 86], [24, 89], [17, 89]])].map((p) => 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z').join('')}"/>`,
				(() => {
					// The chair, front-on: handles behind his shoulders, the wheels as narrow ellipses at his sides, the footrest.
					for (const x of [3.5, 28.5]) loop(s, at(ellipse(x, 74, 2.6, 17, 18)), 1.1);
					for (const x of [6, 26]) draw(s, at([[x, 40], [x, 70]]), 0.9);
					draw(s, at([[5, 40], [7, 40]]), 1.3);
					draw(s, at([[25, 40], [27, 40]]), 1.3);
					draw(s, at([[7, 90], [25, 90]]), 1.2);
					for (const x of [6, 26]) loop(s, at(ellipse(x, 91, 1.4, 1.2, 8)), 0.7);
					return '';
				})(),
			];
		},
	},
	// A nurse on her way off shift: teal scrubs, a lanyard, a ponytail.
	{
		skin: '#c68e63',
		top: TEAL,
		draw: (s, at) => [
			...legs(s, at, TEAL, 54, '#f3ecd8'),
			fill(s, at([[9.5, 13], [10, 7], [16, 5], [22, 7], [26, 12], [25.5, 20], [22.5, 13], [16, 9]]), '#7a6050'),
			onAccent(s, () => {
				draw(s, at([[9.5, 14], [10, 7], [16, 5], [22, 7], [22.5, 14]]), 1);
				shade(s, at([[10, 13], [10.5, 7.5], [16, 5.5], [21.5, 7.5], [22, 13], [16, 9]]), 1.2, 1.3);
				draw(s, at([[22, 9], [26, 12], [25.5, 20]]), 1.2);
				draw(s, at([[12, 25], [15, 31], [16, 38]]), 0.6);
				draw(s, at([[20, 25], [17, 31], [16, 38]]), 0.6);
				loop(s, at(box(14, 38, 18, 43)), 0.7);
				draw(s, at([[12, 25], [16, 30], [20, 25]]), 0.8);
			}),
		],
	},
	// A woman in a blue hijab and a long coat, a tote bag on her shoulder.
	{
		skin: '#d8a57c',
		top: RED,
		draw: (s, at) => {
			const hijab = at([[8, 15], [8.5, 8], [12, 4.5], [16, 4], [20, 4.5], [23.5, 8], [24, 15], [24, 26], [8, 26]]);
			const coat = at([[8, 52], [24, 52], [25, 72], [7, 72]]);
			const bag = at(roundRect(23, 34, 31, 46, 1.5));
			dab(s, hijab, BLUE);
			dab(s, coat, RED);
			dab(s, bag, TAN);
			return [
				...legs(s, at, '#2d2a24', 72),
				onAccent(s, () => {
					loop(s, at([[8, 15], [8.5, 8], [12, 4.5], [16, 4], [20, 4.5], [23.5, 8], [24, 15], [24, 26], [8, 26]]), 1);
					draw(s, at([[10, 20], [16, 23], [22, 20]]), 0.7);
					loop(s, coat, 1);
					draw(s, at([[16, 26], [16, 72]]), 0.6);
					loop(s, bag, 0.9);
					draw(s, at([[24, 34], [21, 25]]), 0.7);
					draw(s, at([[30, 34], [22, 24]]), 0.7);
				}),
			];
		},
	},
	// A young dad with his baby asleep in a sling.
	{
		skin: '#b97d55',
		top: '#cfd6dc',
		draw: (s, at) => {
			const sling = at([[9, 30], [23, 30], [22, 46], [10, 46]]);
			const baby = at(ellipse(16, 32, 4, 3.8, 14));
			dab(s, sling, ORANGE);
			dab(s, baby, '#d9a07a');
			dab(s, at([[9.5, 12], [10, 7], [16, 6], [22, 7], [22.5, 12], [16, 9]]), '#4a3b33');
			return [
				...legs(s, at, BLUE),
				onAccent(s, () => {
					draw(s, at([[9.5, 12], [10, 7], [16, 6], [22, 7], [22.5, 12]]), 1);
					shade(s, at([[10, 11], [10.5, 7.5], [16, 6.5], [21.5, 7.5], [22, 11], [16, 9]]), 1.2, 1.2);
					for (const [x, y] of [[13, 19], [16, 20], [19, 19]] as P[]) dot(s, ...at([[x, y]])[0] ?? [0, 0], 0.4);
					loop(s, sling, 1);
					draw(s, at([[9, 30], [20, 24]]), 0.9);
					draw(s, at([[23, 30], [12, 24]]), 0.9);
					loop(s, baby, 0.9);
					draw(s, at([[14, 32.5], [15.4, 32.5]]), 0.6);
					draw(s, at([[16.6, 32.5], [18, 32.5]]), 0.6);
				}),
			];
		},
	},
	// An older man in a flat cap and a waistcoat, his beard grey.
	{
		skin: '#5e3a24',
		top: TAN,
		draw: (s, at) => {
			const cap = at([[8.5, 10], [10, 5], [16, 3.5], [22, 5], [23.5, 9], [25.5, 10.5], [8.5, 11]]);
			const waistcoat = at([[10, 26], [22, 26], [23, 54], [9, 54]]);
			dab(s, cap, '#9aa5ad');
			dab(s, waistcoat, GREEN);
			return [
				...legs(s, at, '#9aa5ad'),
				onAccent(s, () => {
					loop(s, cap, 1);
					draw(s, at([[10, 16], [11, 20.5], [16, 22.5], [21, 20.5], [22, 16]]), 0.8);
					loop(s, waistcoat, 0.9);
					draw(s, at([[16, 28], [16, 54]]), 0.6);
					for (const y of [34, 40, 46]) dot(s, ...at([[17.5, y]])[0] ?? [0, 0], 0.5);
				}),
			];
		},
	},
];

// 224 x 184: seven voters across; the top row holds a ballot, the bottom row has just handed theirs over. Each frame is its own clipped drawing, so no wash spills into the next.
function voters(): string {
	const frames = VOTERS.flatMap((v, k) =>
		[true, false].map((holding, row) => {
			const s = sheet(8901 + k * 10 + row);
			const inner = finish(s, '0 0 32 92', [], person(s, v, 0, 0, holding));
			return inner.replace(/^<svg [^>]*>/, `<svg x="${k * 32}" y="${row * 92}" width="32" height="92" viewBox="0 0 32 92">`);
		}),
	);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 224 184">${frames.join('')}</svg>`;
}

write('sh-turnout-hall', hall());
write('sh-turnout-board', board());
write('sh-turnout-bar', bar());
write('sh-turnout-clipboard', clipboard());
write('sh-turnout-tally', tally());
write('sh-turnout-box', ballotBox());
write('sh-turnout-pile', pile());
write('sh-turnout-ballot', held());
write('sh-turnout-voters', voters());
