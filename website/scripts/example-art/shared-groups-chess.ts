// Chess clocks in the park, for the Shared "give each group its own copy" take: a stone chess table under a tree, its board, its clock, the plunger, and four players who each lean in to think on their turn.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// Every layer is drawn over the whole table, 200 x 162 with a strip under the ground for the caption, so the page stacks them with no offsets.
const VIEW = '0 0 200 162';
const CREAM = '#fbf6ea';
const TAN = '#d9b07a';
const LIGHT_SQUARE = '#f3e6c8';
const DARK_SQUARE = '#a88f6c';
const BLACK_PIECE = '#3d352d';
const STEEL = '#8f969c';

// A flat fill with no wash wobble, for shapes too small to carry it.
const fill = (s: Sheet, pts: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`);

// The park, the stone table and its two stools.
function park(): string {
	const s = sheet(9101);
	draw(s, [[-4, 144], [204, 144.5]], 1.6);
	for (let x = 6; x < 196; x += 17) draw(s, [[x, 144], [x + 2, 140.5], [x + 3, 144], [x + 5, 141]], 0.7);
	// The tree: a trunk at the left edge and its leaves along the top.
	const trunk: P[] = [[3, 144], [5, 22], [13, 22], [16, 144]];
	loop(s, trunk, 1.6);
	shade(s, [[10, 24], [13, 24], [15.5, 143], [12, 143]], -0.9, 2.4);
	draw(s, [[13, 30], [24, 20], [32, 17]], 1.2);
	const crown: P[] = [[-6, -2]];
	for (let x = -6, i = 0; x < 206; x += 15, i++) crown.push(...arc(x + 7.5, 20 + (i % 3) * 3, 8.5, 6 + (i % 2) * 2, 180, 0, 7));
	crown.push([206, -2]);
	draw(s, crown.slice(1, -1), 1.4);
	for (let x = 6, i = 0; x < 200; x += 19, i++) draw(s, arc(x, 8 + (i % 3) * 4, 4.5, 2.4, 200, 340, 5), 0.7);
	for (let x = 12, i = 0; x < 200; x += 27, i++) draw(s, arc(x, 26 + (i % 2) * 3, 3, 2, 20, 160, 5), 0.6);
	draw(s, [[6, 60], [7, 74]], 0.6);
	draw(s, [[11, 96], [10.5, 112]], 0.6);
	draw(s, [[1, 144], [5, 138]], 1.1);
	draw(s, [[18, 144], [15, 138]], 1.1);

	// The stools: a short stone drum at each end.
	const stools: P[][] = [];
	for (const cx of [24, 176]) {
		const drum: P[] = [...arc(cx, 112, 12, 3.6, 180, 360, 10), [cx + 12, 143], [cx - 12, 143]];
		stools.push(drum);
		loop(s, drum, 1.5);
		draw(s, arc(cx, 112, 12, 3.6, 0, 180, 10), 1.2);
		shade(s, [[cx + 4, 115], [cx + 12, 113], [cx + 12, 143], [cx + 4, 143]], -0.9, 2.6);
	}

	// The table: its top, the front edge, the pedestal and the foot.
	const top: P[] = [[54, 62], [146, 62], [156, 128], [44, 128]];
	const edge: P[] = [[44, 128], [156, 128], [156, 134], [44, 134]];
	const stem: P[] = [[89, 134], [111, 134], [113, 140], [87, 140]];
	const foot: P[] = [[78, 140], [122, 140], [124, 144], [76, 144]];
	for (const part of [top, edge, stem, foot]) loop(s, part, 1.7);
	shade(s, edge, -0.9, 2.4);
	shade(s, [[103, 135], [111, 135], [113, 139], [104, 139]], -0.9, 2);
	for (const [x, y] of [[57, 66], [143, 68], [50, 120], [150, 122], [56, 125], [144, 125]] as P[]) dot(s, x, y, 0.5);
	return finish(s, VIEW, [top, edge, stem, foot, ...stools, trunk]);
}

// A square's corner at rank line r (0 = white's end, on the left) and file line f (0 = the a-file's far edge).
const BOARD = { back: 66, front: 99, left: 66, right: 134, spread: 6 };
function corner(r: number, f: number): P {
	const t = f / 8;
	const x0 = BOARD.left - BOARD.spread * t;
	const x1 = BOARD.right + BOARD.spread * t;
	return [x0 + ((x1 - x0) * r) / 8, BOARD.back + (BOARD.front - BOARD.back) * t];
}

type Kind = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
type Piece = [kind: Kind, square: string];

// One piece standing on its square: outline points from the base up, `dir` the way a knight faces.
function piece(kind: Kind, x: number, y: number, k: number, dir: number): P[] {
	const w = (n: number) => n * k;
	const base: P[] = [[x - w(2.8), y], [x + w(2.8), y], [x + w(2.4), y - w(1.1)]];
	const close: P[] = [[x - w(2.4), y - w(1.1)]];
	if (kind === 'P') return [...base, [x + w(1.2), y - w(3.6)], ...arc(x, y - w(5.2), w(1.7), w(1.7), 60, -240, 10), [x - w(1.2), y - w(3.6)], ...close];
	if (kind === 'R')
		return [...base, [x + w(1.8), y - w(6)], [x + w(2.4), y - w(6)], [x + w(2.4), y - w(8.4)], [x + w(1.3), y - w(8.4)], [x + w(1.3), y - w(7.4)], [x + w(0.5), y - w(7.4)], [x + w(0.5), y - w(8.4)], [x - w(0.5), y - w(8.4)], [x - w(0.5), y - w(7.4)], [x - w(1.3), y - w(7.4)], [x - w(1.3), y - w(8.4)], [x - w(2.4), y - w(8.4)], [x - w(2.4), y - w(6)], [x - w(1.8), y - w(6)], ...close];
	if (kind === 'B') return [...base, [x + w(1.1), y - w(3)], [x + w(2), y - w(6)], [x + w(0.4), y - w(8.6)], [x + w(0.9), y - w(9.6)], [x, y - w(10.4)], [x - w(0.9), y - w(9.6)], [x - w(0.4), y - w(8.6)], [x - w(2), y - w(6)], [x - w(1.1), y - w(3)], ...close];
	if (kind === 'Q')
		return [...base, [x + w(1.2), y - w(3.5)], [x + w(2.8), y - w(9)], [x + w(1.5), y - w(7.4)], [x + w(0.8), y - w(9.6)], [x, y - w(7.6)], [x - w(0.8), y - w(9.6)], [x - w(1.5), y - w(7.4)], [x - w(2.8), y - w(9)], [x - w(1.2), y - w(3.5)], ...close];
	if (kind === 'K')
		return [...base, [x + w(1.2), y - w(3.5)], [x + w(2.2), y - w(8)], [x + w(0.5), y - w(8.6)], [x + w(0.5), y - w(9.6)], [x + w(1.3), y - w(9.6)], [x + w(1.3), y - w(10.6)], [x + w(0.5), y - w(10.6)], [x + w(0.5), y - w(11.8)], [x - w(0.5), y - w(11.8)], [x - w(0.5), y - w(10.6)], [x - w(1.3), y - w(10.6)], [x - w(1.3), y - w(9.6)], [x - w(0.5), y - w(9.6)], [x - w(0.5), y - w(8.6)], [x - w(2.2), y - w(8)], [x - w(1.2), y - w(3.5)], ...close];
	// The knight: a horse's head looking along `dir`, its mane at the back.
	const d = (n: number) => x + n * k * dir;
	return [...base, [d(1.6), y - w(3)], [d(1.2), y - w(5)], [d(3.6), y - w(5.4)], [d(3.9), y - w(6.9)], [d(1.6), y - w(9.2)], [d(0.5), y - w(10.8)], [d(-0.3), y - w(9.6)], [d(-2.3), y - w(7.6)], [d(-2.2), y - w(3)], ...close];
}

// A board and its position, white's pieces facing right.
function board(seed: number, white: Piece[], black: Piece[]): string {
	const s = sheet(seed);
	const marks: string[] = [];
	const frame: P[] = [corner(0, 0), corner(8, 0), corner(8, 8), corner(0, 8)];
	const rim: P[] = [
		[frame[0][0] - 2.5, frame[0][1] - 1.8],
		[frame[1][0] + 2.5, frame[1][1] - 1.8],
		[frame[2][0] + 3, frame[2][1] + 2],
		[frame[3][0] - 3, frame[3][1] + 2],
	];
	dab(s, rim, TAN);
	for (let f = 0; f < 8; f++)
		for (let r = 0; r < 8; r++) fill(s, [corner(r, f), corner(r + 1, f), corner(r + 1, f + 1), corner(r, f + 1)], (f + r) % 2 === 0 ? DARK_SQUARE : LIGHT_SQUARE);
	marks.push(
		onAccent(s, () => {
			loop(s, rim, 1.1);
			loop(s, frame, 1);
		}),
	);
	const standing = [
		...white.map(([kind, at]) => ({ kind, at, colour: CREAM, dir: 1 })),
		...black.map(([kind, at]) => ({ kind, at, colour: BLACK_PIECE, dir: -1 })),
	].map((p) => {
		const f = p.at.charCodeAt(0) - 97;
		const r = Number(p.at[1]) - 1;
		const [x0, y0] = corner(r, f + 0.5);
		const [x1] = corner(r + 1, f + 0.5);
		return { ...p, f, x: (x0 + x1) / 2, y: y0 + 1.2 };
	});
	// Far files first, so nearer pieces stand in front.
	standing.sort((a, b) => a.f - b.f);
	for (const p of standing) {
		const k = 0.95 + (p.f / 8) * 0.2;
		const shape = piece(p.kind, p.x, p.y, k, p.dir);
		fill(s, shape, p.colour);
		marks.push(
			onAccent(s, () => {
				loop(s, shape, 0.45);
				if (p.kind === 'B') draw(s, [[p.x - 0.6 * k, p.y - 7.6 * k], [p.x + 0.8 * k, p.y - 6.4 * k]], 0.45);
			}),
		);
		if (p.kind === 'N' && p.colour === CREAM) marks.push(onAccent(s, () => dot(s, p.x + 1.4 * k * p.dir, p.y - 7.4 * k, 0.4)));
	}
	return finish(s, VIEW, [], marks.join(''));
}

// One analogue face; `minutes` before the hour, the red flag hung near twelve.
function face(s: Sheet, cx: number, cy: number, minutes: number): string {
	const r = 9.4;
	dab(s, ellipse(cx, cy, r, r, 28), CREAM);
	const flag: P[] = [[cx - 0.6, cy - r + 1.6], [cx - 3.4, cy - r + 2.2], [cx - 3.1, cy - r + 5.8], [cx - 0.4, cy - r + 4.6]];
	dab(s, flag, RED);
	return onAccent(s, () => {
		loop(s, ellipse(cx, cy, r, r, 32), 1.2);
		for (let h = 0; h < 12; h++) {
			const a = (h * Math.PI) / 6;
			const [inner, outer] = [r * (h % 3 === 0 ? 0.7 : 0.8), r * 0.92];
			draw(s, [[cx + Math.sin(a) * inner, cy - Math.cos(a) * inner], [cx + Math.sin(a) * outer, cy - Math.cos(a) * outer]], h % 3 === 0 ? 0.8 : 0.5);
		}
		loop(s, flag, 0.6);
		const m = ((60 - minutes) / 60) * Math.PI * 2;
		const h = ((11 + (60 - minutes) / 60) / 12) * Math.PI * 2;
		draw(s, [[cx, cy], [cx + Math.sin(m) * r * 0.82, cy - Math.cos(m) * r * 0.82]], 0.75);
		draw(s, [[cx, cy], [cx + Math.sin(h) * r * 0.52, cy - Math.cos(h) * r * 0.52]], 1.1);
		dot(s, cx, cy, 0.8);
	});
}

// The clock case on the near edge of the table, white's face and plunger on the left; the plungers stand in the holes at x 84 and 116.
function clock(white: number, black: number): string {
	const s = sheet(9301 + white);
	const front = roundRect(64, 104, 136, 127, 2.5);
	const lid: P[] = [[66, 104], [134, 104], [130, 99], [70, 99]];
	dab(s, front, TAN);
	dab(s, lid, TAN);
	const marks = [
		onAccent(s, () => {
			loop(s, front, 1.4);
			loop(s, lid, 1.1);
			for (const x of [84, 116]) loop(s, ellipse(x, 101.4, 3.8, 1.1, 12), 0.7);
			draw(s, [[100, 106], [100, 125]], 0.6);
			shade(s, [[129, 106], [135, 106], [135, 126], [129, 126]], -0.9, 1.8);
		}),
		face(s, 82, 115.4, white),
		face(s, 118, 115.4, black),
	];
	return finish(s, VIEW, [], marks.join(''));
}

// Two 20 x 24 frames: the plunger up, then pressed down into its hole; the rod ends where it enters the lid.
function plunger(): string {
	const s = sheet(9401);
	const marks: string[] = [];
	for (const [x, drop] of [[0, 0], [20, 8]]) {
		const rod = box(x + 8.6, 9 + drop, x + 11.4, 24);
		const knob: P[] = [...arc(x + 10, 8 + drop, 6.4, 5.6, 180, 360, 12), [x + 16.4, 9.4 + drop], [x + 3.6, 9.4 + drop]];
		dab(s, rod, STEEL);
		dab(s, knob, BLACK_PIECE);
		marks.push(
			onAccent(s, () => {
				loop(s, rod, 0.9);
				loop(s, knob, 1.1);
			}),
			`<path fill="#fbf6ea" opacity=".7" d="M${x + 6.5} ${5.4 + drop}q3.5-2.6 7 0q-3.5-1.2-7 0z"/>`,
		);
	}
	return finish(s, '0 0 40 24', [], marks.join(''));
}

interface Look {
	seed: number;
	skin: string;
	top: string;
	hair: 'scarf' | 'fringe' | 'afro' | 'cap';
	glasses?: boolean;
	moustache?: boolean;
}

// A rounded band around the segment a to b, for arms and legs.
function limb(a: P, b: P, r: number): P[] {
	const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
	const deg = (ang * 180) / Math.PI;
	return [...arc(b[0], b[1], r, r, deg - 90, deg + 90, 6), ...arc(a[0], a[1], r, r, deg + 90, deg + 270, 6)];
}

// Turns `p` about the hip, for the lean when it is this player's turn.
const lean = (p: P, by: number): P => {
	const [hx, hy] = [26, 107];
	const [c, n] = [Math.cos(by), Math.sin(by)];
	return [hx + (p[0] - hx) * c - (p[1] - hy) * n, hy + (p[0] - hx) * n + (p[1] - hy) * c];
};

const TROUSERS = '#5d6378';

// A player on the left stool, facing the board; `thinking` leans in with an elbow on the table and a fist under the chin.
function seated(s: Sheet, look: Look, thinking: boolean, place: (p: P) => P): string {
	const tilt = thinking ? 0.3 : 0;
	const at = (pts: P[]) => pts.map((p) => place(lean(p, tilt)));
	const one = (x: number, y: number) => place(lean([x, y], tilt));
	const still = (pts: P[]) => pts.map(place);

	const thigh = still(limb([22, 106], [43, 106.5], 4.6));
	const shin = still(limb([43, 108], [43.5, 138], 3.6));
	const shoe = still([[40, 138.5], [48, 138.5], [50.5, 141.5], [50, 144], [40, 144]]);
	const torso = at([[16, 108], [15.5, 80], ...arc(27, 70, 11.5, 7.5, 185, 355, 10), [39, 80], [39.5, 108]]);
	const neck = at([[24, 55], [30, 55], [30.5, 64], [23.5, 64]]);
	const head = at([...arc(27, 48, 9, 10.4, 100, 340, 20), [36.4, 45], [39.6, 50.6], [36.4, 52], ...arc(27, 48, 9, 10.4, 20, 100, 6)]);
	const parts: [P[], string][] = [[thigh, TROUSERS], [shin, TROUSERS], [shoe, BLACK_PIECE], [torso, look.top], [neck, look.skin], [head, look.skin]];

	let arms: P[][];
	let hands: P[][];
	if (thinking) {
		const shoulder = one(30, 70);
		const chin = one(34, 58.5);
		const elbow = place([55, 92]);
		arms = [at(limb([22, 74], [28, 99], 3.6)), limb(shoulder, elbow, 3.8), limb(elbow, [chin[0], chin[1] + 4], 3.4)];
		hands = [ellipse(chin[0] + 0.4, chin[1] + 2.6, 3, 2.8, 12), still(ellipse(31, 101, 2.8, 2.4, 12))];
	} else {
		arms = [still(limb([19.5, 72], [19, 88], 3.8)), still(limb([18, 87.5], [38.5, 84], 3.6)), still(limb([36, 73], [37.5, 83], 3.4))];
		hands = [still(ellipse(40.5, 83.6, 2.8, 2.8, 12)), still(ellipse(18.6, 89, 2.4, 2.4, 12))];
	}
	for (const arm of arms) parts.push([arm, look.top]);
	for (const hand of hands) parts.push([hand, look.skin]);

	// What covers the head goes on after the head, then the face shows through a scarf.
	let hair: P[] = [];
	if (look.hair === 'scarf') hair = at([...arc(27.6, 47, 11.2, 12.6, 95, 300, 14), [36, 41], [37.4, 48], [35, 56], [37.2, 60], [41, 70], [14.5, 72]]);
	if (look.hair === 'fringe') hair = at([[18.4, 52], [17.6, 43], [22, 37.4], [29, 36.6], [35.6, 39.4], [37.4, 44.6], [33.6, 42.6], [32, 45.4], [29.6, 42.6], [25, 46], [22.6, 52.6]]);
	if (look.hair === 'cap') hair = at([[17.4, 46], [19, 39.6], [26, 37], [34, 38], [40.6, 42], [41.4, 44.6], [35.6, 44.4], [17.4, 47.6]]);
	const face = look.hair === 'scarf' ? at(ellipse(31.6, 48.6, 5.4, 7.8, 18)) : [];
	if (look.hair === 'afro') hair = at(ellipse(25.6, 42.6, 12.4, 11.4, 22));
	if (look.hair !== 'afro' && hair.length) parts.push([hair, look.hair === 'scarf' ? PINK : look.hair === 'cap' ? TAN : BLACK_PIECE]);
	if (face.length) parts.push([face, look.skin]);
	for (const [pts, colour] of parts) dab(s, pts, colour);

	// Dark hair and shoes take the page's own ink, so they still show against a dark page.
	const inked = [shoe, ...(look.hair === 'fringe' ? [hair] : [])];
	for (const pts of inked) loop(s, pts, 1.1);
	return onAccent(s, () => {
		for (const [pts] of parts) if (!inked.includes(pts)) loop(s, pts, pts === face ? 0.8 : 1.1);
		if (look.hair === 'afro')
			for (let i = 0; i < 12; i++) {
				const a = 115 + i * 21;
				const [px, py] = one(25.6 + Math.cos((a * Math.PI) / 180) * 11, 43 + Math.sin((a * Math.PI) / 180) * 10);
				loop(s, ellipse(px, py, 2.6, 2.3, 8), 0.7);
			}
		if (look.hair === 'fringe') shade(s, hair, 0.6, 1.4);
		if (look.hair === 'cap') draw(s, at([[20, 42], [33, 40.6]]), 0.6);
		if (look.hair === 'scarf') draw(s, at([[19, 60], [24, 66], [30, 67.4]]), 0.6);
		// The face, turned toward the board: the near eye, the far eye, the mouth.
		const eyes = [one(30.8, 46.6), one(35, 46.8)];
		if (thinking) for (const [ex, ey] of eyes) draw(s, [[ex - 1.3, ey + 0.7], [ex + 1.3, ey + 0.7]], 0.8);
		else for (const [ex, ey] of eyes) dot(s, ex, ey, 0.85);
		if (look.glasses) {
			for (const [ex, ey] of eyes) loop(s, ellipse(ex, ey, 2.1, 1.8, 10), 0.5);
			draw(s, [eyes[0], one(24, 46)], 0.5);
		}
		if (look.moustache) {
			const tache = at([[31.4, 54.2], [35, 53.2], [37.8, 54.8], [34.4, 56]]);
			loop(s, tache, 0.6);
			shade(s, tache, 0.5, 0.8);
		}
		draw(s, at(thinking ? [[32, 57.2], [35.2, 56.8]] : [[31.6, 56.4], [33.8, 57.6], [36, 56.2]]), 0.8);
		if (look.hair !== 'scarf') draw(s, at(arc(21.6, 48.6, 1.8, 2.8, 90, 270, 6)), 0.7);
		if (look.hair === 'cap') draw(s, at([[41.4, 44.6], [44, 45.2]]), 0.9);
	});
}

// Two frames side by side, waiting then thinking; the black player is drawn mirrored on the right stool.
function player(look: Look, right: boolean): string {
	const s = sheet(look.seed);
	const marks: string[] = [];
	for (const [frame, thinking] of [[0, false], [200, true]] as const) {
		const place = (p: P): P => [(right ? 200 - p[0] : p[0]) + frame, p[1]];
		marks.push(seated(s, look, thinking, place));
	}
	return finish(s, '0 0 400 162', [], marks.join(''));
}

const ITALIAN = {
	white: [['K', 'g1'], ['Q', 'd1'], ['R', 'a1'], ['R', 'f1'], ['B', 'c1'], ['B', 'c4'], ['N', 'b1'], ['N', 'f3'], ...['a2', 'b2', 'c3', 'd3', 'e4', 'f2', 'g2', 'h2'].map((at) => ['P', at])] as Piece[],
	black: [['K', 'g8'], ['Q', 'd8'], ['R', 'a8'], ['R', 'f8'], ['B', 'c8'], ['B', 'c5'], ['N', 'c6'], ['N', 'f6'], ...['a7', 'b7', 'c7', 'd6', 'e5', 'f7', 'g7', 'h7'].map((at) => ['P', at])] as Piece[],
};
const ROOK_ENDING = {
	white: [['K', 'g2'], ['R', 'a8'], ...['a6', 'f2', 'g3', 'h3'].map((at) => ['P', at])] as Piece[],
	black: [['K', 'g7'], ['R', 'a2'], ...['f7', 'g6', 'h5'].map((at) => ['P', at])] as Piece[],
};

write('sh-chess-park', park());
write('sh-chess-italian', board(9201, ITALIAN.white, ITALIAN.black));
write('sh-chess-rook-ending', board(9211, ROOK_ENDING.white, ROOK_ENDING.black));
write('sh-chess-clock', clock(4, 7));
write('sh-chess-plunger', plunger());
write('sh-chess-haddad', player({ seed: 9501, skin: '#d8a47c', top: '#b7a6dd', hair: 'scarf', glasses: true }, false));
write('sh-chess-jun', player({ seed: 9511, skin: '#f0cda8', top: GREEN, hair: 'fringe' }, true));
write('sh-chess-samuel', player({ seed: 9521, skin: '#7a4e36', top: YELLOW, hair: 'afro', glasses: true }, false));
write('sh-chess-luis', player({ seed: 9531, skin: '#c99266', top: BLUE, hair: 'cap', moustache: true }, true));
