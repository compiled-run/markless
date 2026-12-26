// A theatre stage seen from the stalls: the arch, a purple house curtain with its pelmet and rope, the stage manager's cue box, four set pieces on a wheeled wagon, the stagehand who moves them, and the backs of the audience's heads.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';

export const W = 640;
export const H = 400;
const CX = 320;
const STAGE = 300;
const WAGON = 284;
/** The arch opening: the curtain hangs across it and the stage is seen through it. */
const LEFT = 86;
const RIGHT = 554;
/** Where the curtain hem hangs when it is down, and when it is flown up under the pelmet. */
const HEM_DOWN = 278;
const HEM_UP = 128;
/** The stagehand wheels the next piece to here, beside the one on stage, before swapping them. */
const BESIDE = 186;
const OFF_LEFT = 16;
const OFF_RIGHT = 640;
const HAND = BESIDE - 74;

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

/** Set pieces are laid out full size and drawn smaller, standing on the wagon, so each clears the pelmet. */
const K = 0.74;
const fit = (pts: P[]): P[] => pts.map(([x, y]) => [CX + (x - CX) * K, WAGON + (y - WAGON) * K]);

const opening: P[] = [[LEFT, STAGE], [LEFT, 98], ...curve([[LEFT, 98], [CX, 78], [RIGHT, 98]], 16), [RIGHT, STAGE]];

/** The auditorium wall and the arch, painted over everything behind the opening so the flown curtain hides above it. */
function archArt() {
	const wall = box(0, 0, W, 322);
	const reveal = [...curve([[LEFT - 14, STAGE], [LEFT - 14, 90], [CX, 64], [RIGHT + 14, 90], [RIGHT + 14, STAGE]], 16)];
	const crest = curve([[CX - 30, 62], [CX - 26, 40], [CX, 30], [CX + 26, 40], [CX + 30, 62]], 6);
	const ribs = [-18, -9, 0, 9, 18].map((d, i) => stroke([[CX + d * 0.4, 60], [CX + d, 38 + Math.abs(d) * 0.3]], { w: 0.8, seed: 1020 + i, over: 0.2 })).join('');
	const pilasters = [30, 610].map((x, i) => outline(box(x - 14, 110, x + 14, 316), { w: 1.2, heavy: 0.8, seed: 1030 + i })).join('');
	return {
		frame: shape(wall) + shape(opening),
		ink:
			outline(opening, { w: 2, heavy: 1.4, seed: 1001, centre: [CX, 200] }) +
			line(reveal, { w: 1.3, heavy: 0.8, seed: 1002 }) +
			line(loop(crest), { w: 1.3, heavy: 0.9, seed: 1003 }) +
			ribs +
			pilasters +
			line([[0, 322], [W, 323]], { w: 1.6, heavy: 1, seed: 1004, over: 1 }),
		hatch:
			hatch([[LEFT - 14, STAGE], [LEFT - 14, 96], [LEFT, 98], [LEFT, STAGE]], 1.45, 2.2, 1010, { cluster: 4, skip: 0.15 }) +
			hatch([[RIGHT, STAGE], [RIGHT, 98], [RIGHT + 14, 96], [RIGHT + 14, STAGE]], 1.65, 2.2, 1011, { cluster: 4, skip: 0.15 }) +
			hatch(box(0, 0, W, 22), 0.15, 5, 1012, { cluster: 4, skip: 0.5, trim: 0.5 }),
		crest: shape(crest),
	};
}

/** Behind the curtain line: the back cloth, the boards running back, and the two black masking flats at the sides. */
function stageArt() {
	const cloth = box(LEFT, 80, RIGHT, 252);
	const floor: P[] = [[LEFT, STAGE], [118, 252], [522, 252], [RIGHT, STAGE]];
	const boards = Array.from({ length: 11 }, (_, k) => {
		const front = LEFT + ((RIGHT - LEFT) * (k + 1)) / 12;
		const back = 118 + ((522 - 118) * (k + 1)) / 12;
		return shape([[front, STAGE], [back, 252]], false);
	}).join('');
	const legs = [box(LEFT, 92, 102, STAGE), box(538, 92, RIGHT, STAGE)];
	return {
		cloth: shape(cloth),
		clothHatch: hatch(box(LEFT, 80, RIGHT, 150), 0.12, 4, 1101, { cluster: 4, skip: 0.45, trim: 0.5 }),
		painted:
			stroke(curve([[LEFT + 4, 226], [160, 204], [236, 218], [318, 196], [410, 214], [480, 200], [RIGHT - 4, 222]], 8), { w: 1, seed: 1110, over: 0.4 }) +
			[[170, 150], [440, 140]].map(([x, y], i) => stroke(curve([[x - 26, y + 6], [x - 14, y - 4], [x, y + 2], [x + 12, y - 6], [x + 28, y + 6]], 4), { w: 0.9, seed: 1111 + i, over: 0.3 })).join(''),
		wood: shape(floor),
		boards,
		ink: line([[LEFT, 252], [RIGHT, 252]], { w: 1.2, seed: 1102, over: 0.6 }) + line([[LEFT, STAGE], [RIGHT, STAGE + 0.5]], { w: 1.8, heavy: 1.2, seed: 1103, over: 0.8 }),
		legs: legs.map((leg) => shape(leg)).join(''),
		legHatch: legs.map((leg, i) => hatch(leg, 1.2, 1.4, 1104 + i, { cluster: 5, skip: 0 }) + hatch(leg, -1.1, 1.8, 1106 + i, { cluster: 5, skip: 0.1 })).join(''),
		legInk: legs.map((leg, i) => outline(leg, { w: 1.2, seed: 1108 + i })).join(''),
	};
}

/** The wagon every piece stands on: a low platform on two castors. */
function wagon(seed: number) {
	const deck = box(CX - 62, WAGON, CX + 62, WAGON + 9, 2);
	const wheels = [CX - 46, CX + 46].map((x) => ellipse(x, WAGON + 12, 4.5, 4.5, 12));
	return {
		fill: shape(deck),
		ink: outline(deck, { w: 1.3, heavy: 1, seed }) + wheels.map((w, i) => outline(w, { w: 1, seed: seed + 1 + i })).join(''),
	};
}

type Piece = { fill: string; wash: string; hatch: string; ink: string };

function piece(parts: P[][], ink: string, shade: P[], seed: number): Piece {
	const deck = wagon(seed + 50);
	return {
		fill: parts.map((part) => shape(part)).join('') + deck.fill,
		wash: parts.map((part, i) => wash(part, seed + 40 + i, 2.5, 3)).join(''),
		hatch: hatch(shade, 1.2, 2.4, seed + 41, { cluster: 4, skip: 0.15, trim: 0.3 }),
		ink: ink + deck.ink,
	};
}

/** A cut-out tree: a trunk and a lumpy round crown. */
function tree(): Piece {
	const trunk = fit([[CX - 10, WAGON], [CX - 6, 219], [CX + 6, 219], [CX + 10, WAGON]]);
	const crown = fit(Array.from({ length: 64 }, (_, i): P => {
		const a = (i / 64) * Math.PI * 2;
		const r = 1 + 0.09 * Math.abs(Math.sin(i * 0.62));
		return [CX + Math.cos(a) * 54 * r, 172 + Math.sin(a) * 46 * r];
	}));
	const ink = line([trunk[0] as P, trunk[1] as P], { w: 1.5, heavy: 1, seed: 1201 }) + line([trunk[2] as P, trunk[3] as P], { w: 1.5, heavy: 1, seed: 1203 }) + outline(crown, { w: 1.5, heavy: 1.1, seed: 1202, centre: [CX, 172] }) + [[CX - 24, 160], [CX + 18, 150], [CX + 2, 186], [CX - 30, 188], [CX + 30, 182]].map(([x, y], i) => stroke(fit(arc(x, y, 9, 6, 3.4, 5.8, 8)), { w: 0.9, seed: 1210 + i, over: 0.2 })).join('');
	return piece([trunk, crown], ink, fit([[CX + 20, 140], [CX + 56, 160], [CX + 50, 200], [CX + 20, 214]]), 1200);
}

/** A street lamp: a stepped base, a tall post, a crossbar and a four-paned lantern with a little roof. */
function lamp(): Piece {
	const base = fit([[CX - 16, WAGON], [CX - 12, 268], [CX + 12, 268], [CX + 16, WAGON]]);
	const post = fit(box(CX - 4, 166, CX + 4, 268));
	const lantern = fit([[CX - 16, 132], [CX + 16, 132], [CX + 12, 166], [CX - 12, 166]]);
	const roof = fit([[CX - 22, 132], [CX, 112], [CX + 22, 132]]);
	const ink =
		outline(base, { w: 1.4, heavy: 1, seed: 1301 }) +
		outline(post, { w: 1.3, heavy: 1, seed: 1302 }) +
		outline(lantern, { w: 1.4, heavy: 1, seed: 1303 }) +
		outline(roof, { w: 1.4, heavy: 1, seed: 1304 }) +
		stroke(fit([[CX - 24, 186], [CX + 24, 186]]), { w: 1.6, seed: 1305, over: 0.3 }) +
		stroke(fit([[CX, 132], [CX, 166]]), { w: 0.9, seed: 1306, over: 0.1 }) +
		outline(fit(ellipse(CX, 108, 3, 3, 10)), { w: 1, seed: 1307 });
	return piece([base, post, lantern, roof], ink, fit([[CX + 2, 166], [CX + 4, 166], [CX + 4, 268], [CX + 2, 268]]), 1300);
}

/** A throne: a tall pointed back with a round crest, arms, a seat with a cushion and four short legs. */
function throne(): Piece {
	const back = fit([[CX - 38, 244], [CX - 40, 160], [CX - 20, 150], [CX, 124], [CX + 20, 150], [CX + 40, 160], [CX + 38, 244]]);
	const seat = fit(box(CX - 46, 240, CX + 46, 254, 3));
	const legs = [box(CX - 44, 254, CX - 34, WAGON), box(CX + 34, 254, CX + 44, WAGON)].map(fit);
	const arms = [box(CX - 52, 214, CX - 38, 242, 3), box(CX + 38, 214, CX + 52, 242, 3)].map(fit);
	const gem = fit(ellipse(CX, 172, 10, 10, 16));
	const ink =
		outline(back, { w: 1.5, heavy: 1.1, seed: 1401, centre: [CX, 190] }) +
		outline(seat, { w: 1.4, heavy: 1, seed: 1402 }) +
		legs.map((leg, i) => outline(leg, { w: 1.2, seed: 1403 + i })).join('') +
		arms.map((part, i) => outline(part, { w: 1.2, heavy: 0.8, seed: 1405 + i })).join('') +
		outline(gem, { w: 1.2, seed: 1407 }) +
		stroke(fit(curve([[CX - 30, 236], [CX, 228], [CX + 30, 236]], 6)), { w: 1, seed: 1408, over: 0.2 });
	return piece([back, seat, ...legs, ...arms], ink, fit([[CX + 18, 156], [CX + 40, 160], [CX + 38, 244], [CX + 18, 244]]), 1400);
}

/** A little house flat: a wall with a door and a cross-barred window, a pitched roof and a chimney. */
function house(): Piece {
	const wall = fit(box(CX - 58, 194, CX + 58, WAGON));
	const roof = fit([[CX - 66, 196], [CX, 144], [CX + 66, 196]]);
	const chimney = fit(box(CX + 26, 150, CX + 40, 176));
	const door = fit(box(CX + 8, 242, CX + 32, WAGON, 2));
	const window = fit(box(CX - 42, 214, CX - 14, 240, 2));
	const ink =
		outline(wall, { w: 1.5, heavy: 1.1, seed: 1501, centre: [CX, 240] }) +
		outline(roof, { w: 1.5, heavy: 1.1, seed: 1502 }) +
		outline(chimney, { w: 1.3, seed: 1503 }) +
		outline(door, { w: 1.3, heavy: 0.9, seed: 1504 }) +
		outline(window, { w: 1.2, seed: 1505 }) +
		stroke(fit([[CX - 28, 214], [CX - 28, 240]]), { w: 1, seed: 1506, over: 0.1 }) +
		stroke(fit([[CX - 42, 227], [CX - 14, 227]]), { w: 1, seed: 1507, over: 0.1 }) +
		outline(fit(ellipse(CX + 27, 264, 2.4, 2.4, 8)), { w: 0.8, seed: 1508 });
	return piece([wall, roof, chimney], ink, fit([[CX + 30, 196], [CX + 58, 196], [CX + 58, WAGON], [CX + 30, WAGON]]), 1500);
}

/** A boot with a striped sock above it, toe pointing out from `x`; the same pair the stagehand wears on stage. */
function boot(x: number, ground: number, side: number, seed: number) {
	const shoe: P[] = [[x - 6 * side, ground], [x - 6 * side, ground - 8], [x + 4 * side, ground - 9], [x + 12 * side, ground - 4], [x + 12 * side, ground]];
	const sock = box(Math.min(x - 5 * side, x + 3 * side), ground - 22, Math.max(x - 5 * side, x + 3 * side), ground - 8);
	const stripes = [ground - 19, ground - 14].map((y, i) => stroke([[x - 5 * side, y], [x + 3 * side, y]], { w: 2, seed: seed + 3 + i, over: 0.1 })).join('');
	return {
		sock: shape(sock),
		shoe: shape(shoe),
		ink: outline(sock, { w: 1, seed: seed + 1 }) + outline(shoe, { w: 1.2, heavy: 0.8, seed: seed + 2 }) + stripes,
	};
}

/** The stagehand, front-on in black with a cap, one arm out to the set piece's edge; striped socks over his boots. */
function stagehand() {
	const x = HAND;
	const head = ellipse(x, 158, 12, 14, 24);
	const cap: P[] = [[x - 13, 154], ...curve([[x - 13, 152], [x - 8, 140], [x, 137], [x + 8, 140], [x + 13, 152]], 4), [x + 26, 154]];
	const body: P[] = [[x - 18, 178], [x + 18, 178], [x + 20, 236], [x - 20, 236]];
	const legs = [box(x - 16, 236, x - 3, 262), box(x + 3, 236, x + 16, 262)];
	const armLeft: P[] = [[x - 18, 180], [x - 26, 212], [x - 22, 232], [x - 16, 230], [x - 18, 196]];
	const armRight: P[] = [[x + 16, 182], [x + 44, 198], [x + 56, 202], [x + 56, 210], [x + 42, 208], [x + 16, 194]];
	const boots = [boot(x - 10, WAGON + 12, -1, 1640), boot(x + 10, WAGON + 12, 1, 1650)];
	const clothes = [body, ...legs, armLeft, armRight];
	return {
		skin: shape(head) + shape(ellipse(x + 59, 206, 5, 5, 10)),
		clothes: clothes.map((part) => shape(part)).join('') + shape(cap),
		hatch: clothes.map((part, i) => hatch(part, 1.1, 1.6, 1610 + i, { cluster: 5, skip: 0.05, trim: 0.1 }) + hatch(part, -0.9, 2.2, 1620 + i, { cluster: 5, skip: 0.2, trim: 0.1 })).join(''),
		socks: boots.map((b) => b.sock).join(''),
		shoes: boots.map((b) => b.shoe).join(''),
		ink:
			outline(head, { w: 1.3, heavy: 0.9, seed: 1601 }) +
			outline(cap, { w: 1.3, heavy: 1, seed: 1602 }) +
			clothes.map((part, i) => outline(part, { w: 1.3, heavy: 1, seed: 1603 + i })).join('') +
			outline(ellipse(x + 59, 206, 5, 5, 10), { w: 1, seed: 1609 }) +
			boots.map((b) => b.ink).join('') +
			[x - 5, x + 5].map((ex, i) => shape(ellipse(ex, 158, 1.5, 1.8, 8)) + stroke([[ex - 3, 152], [ex + 3, 152 - i]], { w: 0.8, seed: 1630 + i, over: 0.1 })).join('') +
			stroke(curve([[x - 4, 166], [x, 167], [x + 4, 166]], 3), { w: 0.8, seed: 1632, over: 0.1 }),
	};
}

/** The same striped socks and boots, seen in the gap under the curtain hem while the stage is set behind it. */
function feetArt() {
	const pair = (x: number, seed: number) => [boot(x - 10, STAGE - 1, -1, seed), boot(x + 10, STAGE - 1, 1, seed + 10)];
	const all = [...pair(276, 1700), ...pair(372, 1720)];
	return {
		socks: all.map((b) => b.sock).join(''),
		shoes: all.map((b) => b.shoe).join(''),
		ink: all.map((b) => b.ink).join(''),
	};
}

/** The house curtain: a purple panel in pleats, drawn hanging down with its hem just above the boards. */
function curtainArt() {
	const pleats = 18;
	const width = (RIGHT - LEFT) / pleats;
	const hem: P[] = Array.from({ length: pleats * 4 + 1 }, (_, i) => [LEFT + (i * width) / 4, HEM_DOWN - Math.abs(Math.sin((i * Math.PI) / 4)) * 5]);
	const panel: P[] = [[LEFT - 2, -180], [RIGHT + 2, -180], ...hem.slice().reverse()];
	const folds = Array.from({ length: pleats - 1 }, (_, k) => {
		const x = LEFT + (k + 1) * width;
		return stroke([[x, 76], [x + (k % 2 ? 1.5 : -1.5), (HEM_DOWN + 76) / 2], [x, HEM_DOWN - 4]], { w: 1, heavy: 0.6, seed: 1801 + k, over: 0.2 });
	}).join('');
	const shade = Array.from({ length: pleats / 2 }, (_, k) => hatch(box(LEFT + 2 * k * width + width * 0.45, 70, LEFT + (2 * k + 1) * width, HEM_DOWN - 6), 1.5, 2.3, 1830 + k, { cluster: 4, skip: 0.15, trim: 0.15 })).join('');
	return {
		fill: shape(panel),
		ink: folds + line(hem, { w: 1.6, heavy: 1, seed: 1820 }),
		hatch: shade,
		rise: at(HEM_UP - HEM_DOWN),
	};
}

/** The pelmet across the top of the opening: scalloped swags with a tassel between each. */
function pelmetArt() {
	const swags = 6;
	const width = (RIGHT - LEFT) / swags;
	const bottom = Array.from({ length: swags }, (_, k) => curve([[LEFT + k * width, 108], [LEFT + (k + 0.5) * width, 124], [LEFT + (k + 1) * width, 108]], 6)).flat();
	const body: P[] = [[LEFT - 4, 76], [RIGHT + 4, 76], [RIGHT + 4, 108], ...bottom.slice().reverse(), [LEFT - 4, 108]];
	const tassels = Array.from({ length: swags - 1 }, (_, k) => {
		const x = LEFT + (k + 1) * width;
		return outline([[x - 3, 110], [x + 3, 110], [x + 5, 124], [x - 5, 124]], { w: 0.9, seed: 1910 + k });
	}).join('');
	return {
		fill: shape(body),
		ink: outline(body, { w: 1.5, heavy: 1, seed: 1901 }) + tassels + Array.from({ length: swags }, (_, k) => stroke(curve([[LEFT + k * width + 6, 100], [LEFT + (k + 0.5) * width, 112], [LEFT + (k + 1) * width - 6, 100]], 5), { w: 0.8, seed: 1920 + k, over: 0.2 })).join(''),
		hatch: hatch(box(LEFT, 78, RIGHT, 96), 1.5, 3, 1930, { cluster: 4, skip: 0.3, trim: 0.3 }),
	};
}

/** On the left of the arch: the scene-number card, and the stage manager's cue box with its light and the GO button. */
function cueArt() {
	const card = box(16, 128, 74, 182, 3);
	const panel = box(14, 204, 76, 302, 4);
	const bulb = ellipse(45, 222, 9, 9, 16);
	const button = ellipse(45, 268, 20, 20, 28);
	return {
		card: shape(card),
		cardInk: outline(card, { w: 1.4, heavy: 1, seed: 2001 }) + stroke([[30, 128], [45, 112], [60, 128]], { w: 1, seed: 2002, over: 0.2 }) + outline(ellipse(45, 112, 2.5, 2.5, 8), { w: 0.9, seed: 2003 }),
		number: [at(45), at(158)] as P,
		numberSize: at(34),
		panel: shape(panel),
		panelInk: outline(panel, { w: 1.5, heavy: 1.1, seed: 2004 }) + outline(bulb, { w: 1.1, seed: 2005 }) + [0, 1, 2].map((k) => stroke([[38 + k * 7, 232], [38 + k * 7, 238]], { w: 0.8, seed: 2006 + k, over: 0.1 })).join(''),
		bulb: shape(bulb),
		button: shape(button),
		buttonInk: outline(button, { w: 1.5, heavy: 1, seed: 2010 }),
		go: [at(45), at(269)] as P,
		goSize: at(15),
		hint: stroke(curve([[96, 330], [92, 304], [76, 290]], 6), { w: 1.1, seed: 2011, over: 0.4 }) + stroke([[72, 300], [74, 288], [86, 290]], { w: 1.1, seed: 2012, over: 0.3 }),
	};
}

/** On the right of the arch: the curtain rope over its pulley, down to a pink grip and a cleat. */
function ropeArt() {
	const x = 600;
	const pulley = ellipse(x - 6, 54, 8, 8, 16);
	const rope = curve([[RIGHT - 6, 70], [x - 12, 50], [x + 2, 56], [x + 2, 150], [x + 1, 210]], 8);
	const grip = box(x - 9, 206, x + 11, 252, 8);
	const cleat = box(x - 14, 286, x + 16, 292, 2);
	return {
		ink: outline(pulley, { w: 1.2, seed: 2101 }) + line(rope, { w: 2, heavy: 0.6, seed: 2102 }) + stroke(curve([[x + 1, 252], [x - 4, 268], [x + 4, 280], [x, 288]], 5), { w: 1.6, seed: 2103, over: 0.2 }) + outline(cleat, { w: 1.2, seed: 2104 }),
		grip: shape(grip),
		gripInk: outline(grip, { w: 1.4, heavy: 1, seed: 2105 }) + [218, 230, 242].map((y, i) => stroke([[x - 7, y], [x + 9, y - 3]], { w: 0.8, seed: 2106 + i, over: 0.1 })).join(''),
		hint: stroke(curve([[560, 336], [574, 300], [588, 262]], 6), { w: 1.1, seed: 2110, over: 0.4 }) + stroke([[582, 270], [589, 258], [596, 270]], { w: 1.1, seed: 2111, over: 0.3 }),
	};
}

/** The front of the stage with its footlights, and the backs of the audience's heads in the dark of the stalls. */
function frontArt() {
	const apron: P[] = [[LEFT - 30, STAGE], [RIGHT + 30, STAGE], [RIGHT + 40, 318], [LEFT - 40, 318]];
	const hoods = [150, 235, 320, 405, 490].map((x) => [...arc(x, STAGE + 1, 13, 9, Math.PI, Math.PI * 2, 10)]);
	const heads: [number, number, number][] = [[36, 368, 26], [118, 362, 24], [204, 372, 27], [292, 364, 25], [380, 370, 28], [464, 362, 24], [548, 368, 26], [626, 364, 22]];
	const shapes = heads.map(([x, y, r], i) => {
		const skull = ellipse(x, y, r * 0.86, r, 26);
		const shoulders: P[] = [[x - r * 2.1, H + 4], ...curve([[x - r * 2, H - 2], [x - r * 1.2, y + r * 0.95], [x, y + r * 0.85], [x + r * 1.2, y + r * 0.95], [x + r * 2, H - 2]], 5), [x + r * 2.1, H + 4]];
		return { skull, shoulders, seed: 2200 + i * 10, bun: i % 3 === 1 ? ellipse(x, y - r * 0.95, r * 0.35, r * 0.3, 12) : undefined };
	});
	return {
		stalls: shape(box(0, 322, W, H)),
		stallsHatch: hatch(box(0, 322, W, H), 0.2, 3.2, 2190, { cluster: 4, skip: 0.35, trim: 0.4 }),
		apron: shape(apron),
		apronInk: outline(apron, { w: 1.6, heavy: 1.2, seed: 2180 }) + hoods.map((h, i) => line(h, { w: 1.3, heavy: 0.8, seed: 2181 + i })).join(''),
		lights: hoods.map((h) => shape(h)).join(''),
		heads: shapes.map(({ skull, shoulders, bun }) => shape(skull) + shape(shoulders) + (bun ? shape(bun) : '')).join(''),
		headHatch: shapes.map(({ skull, shoulders, seed }) => hatch(skull, 1.3, 1.5, seed, { cluster: 5, skip: 0.05, trim: 0.1 }) + hatch(skull, -1.0, 2.2, seed + 1, { cluster: 4, skip: 0.2 }) + hatch(shoulders, 0.3, 2, seed + 2, { cluster: 4, skip: 0.1 })).join(''),
		headInk: shapes.map(({ skull, shoulders, bun, seed }) => outline(skull, { w: 1.3, heavy: 0.9, seed: seed + 3 }) + line(shoulders, { w: 1.3, heavy: 0.9, seed: seed + 4 }) + (bun ? outline(bun, { w: 1.1, seed: seed + 5 }) : '')).join(''),
	};
}

/** The whole figure, frozen into curtain.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		arch: archArt(),
		stage: stageArt(),
		sets: [tree(), lamp(), throne(), house()],
		stagehand: stagehand(),
		feet: feetArt(),
		curtain: curtainArt(),
		pelmet: pelmetArt(),
		cue: cueArt(),
		rope: ropeArt(),
		front: frontArt(),
		/** How far the next piece and its stagehand travel, in drawing units. */
		moves: { start: at(OFF_LEFT - BESIDE), beside: at(BESIDE - CX), off: at(OFF_RIGHT - CX + 60) },
		goHit: { x: 10 / W, y: 198 / H, w: 72 / W, h: 110 / H },
		ropeHit: { x: 574 / W, y: 40 / H, w: 56 / W, h: 258 / H },
	};
}
