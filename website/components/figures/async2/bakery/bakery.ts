// A bakery across the street with its brick oven and the recipe card pinned in its window; your kitchen with your own oven and a table where the bakery's open cake box stands.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { hull } from '../../ink/ink.ts';

export const W = 640;
export const H = 360;
const FLOOR = 300;

/** Where the recipe card hangs: pinned in the bakery window, then clipped above your oven. */
const CARD_HOME: P = [140, 152];
const CARD_HERE: P = [300, 78];

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

function groundArt() {
	const street: P[] = [[0, FLOOR], [236, FLOOR], [236, H], [0, H]];
	const floor: P[] = [[236, FLOOR], [W, FLOOR], [W, H], [236, H]];
	const tiles = [44, 80, 116, 152, 188].map((y, i) => shape([[236, y], [W, y + (i % 2 ? 0.6 : -0.4)]], false)).join('');
	const joints = Array.from({ length: 12 }, (_, k) => 250 + k * 34).flatMap((x, k) => [44, 80, 116, 152, 188].slice(0, 4).map((y, i) => shape([[x + ((i + k) % 2) * 17, y], [x + ((i + k) % 2) * 17, y + 36]], false))).join('');
	return {
		ink:
			line([[0, FLOOR], [236, FLOOR + 0.5]], { w: 1.8, heavy: 1, seed: 101, over: 1 }) +
			line([[236, FLOOR], [W, FLOOR + 1]], { w: 1.8, heavy: 1, seed: 102, over: 1 }) +
			line([[236, 8], [237, FLOOR]], { w: 1.6, heavy: 0.8, seed: 103, over: 1 }) +
			line([[0, FLOOR + 14], [236, FLOOR + 15]], { w: 1, seed: 104, over: 0.6 }),
		tiles,
		joints,
		hatch: hatch(street, 0.2, 6, 105, { cluster: 4, skip: 0.5, trim: 0.5 }) + hatch(floor, 2.6, 7, 106, { cluster: 4, skip: 0.45, trim: 0.5 }),
		trip: shape(curve([[150, 28], [330, 2], [520, 30], [548, 120]], 10), false),
		tripHead: stroke([[538, 108], [548, 122], [556, 106]], { w: 1.1, seed: 107, over: 0.3 }),
	};
}

/** The bakery front: a signboard with a loaf and a cake, a striped awning, the shop window with the brick oven inside, and the door. */
function bakeryArt() {
	const facade = box(16, 20, 222, FLOOR);
	const board = box(38, 26, 196, 62, 4);
	const awning: P[] = [[10, 68], [228, 68], ...Array.from({ length: 9 }, (_, k) => {
		const x0 = 228 - k * (218 / 9);
		return curve([[x0, 104], [x0 - 218 / 18, 112], [x0 - 218 / 9, 104]], 4);
	}).flat(), [10, 104]];
	const seams = Array.from({ length: 8 }, (_, k) => stroke([[10 + (k + 1) * (218 / 9), 70], [10 + (k + 1) * (218 / 9), 106]], { w: 0.8, seed: 176 + k, over: 0.2 })).join('');
	const stripes = [0, 2, 4, 6, 8].map((k) => hatch(box(10 + k * (218 / 9), 68, 10 + (k + 1) * (218 / 9), 110), 1.4, 2.6, 120 + k, { cluster: 3, skip: 0.1, trim: 0.2 })).join('');
	const pane = box(30, 120, 172, 252, 3);
	const dome: P[] = [[40, 250], ...curve([[40, 236], [46, 186], [76, 166], [106, 186], [112, 236]], 6), [112, 250]];
	const mouth: P[] = [[56, 250], ...curve([[56, 232], [62, 210], [76, 204], [90, 210], [96, 232]], 5), [96, 250]];
	const bricks = [194, 212, 230].map((y, i) => stroke(curve([[44, y + 6], [76, y - 10 - i * 2], [108, y + 6]], 6), { w: 0.8, seed: 130 + i, over: 0.3 })).join('');
	const door = box(182, 140, 212, FLOOR);
	const loaf: P[] = curve([[60, 54], [62, 38], [82, 32], [102, 38], [104, 54], [60, 54]], 5);
	const icon = cakeIcon(148, 54, 18, 140);
	return {
		paper: shape(facade),
		glass: shape(pane),
		board: shape(board),
		kraft: shape(loaf) + shape(dome),
		dark: hatch(mouth, 0.8, 1.4, 150, { cluster: 5, skip: 0, trim: 0.1 }) + hatch(mouth, -0.7, 1.8, 151, { cluster: 5, skip: 0.1, trim: 0.1 }),
		hatch: stripes + hatch(box(16, 110, 222, 118), 0.1, 2.6, 152, { cluster: 4, skip: 0.2 }) + hatch(door, 1.3, 3.2, 153, { cluster: 4, skip: 0.3, trim: 0.4 }) + hatch(box(172, 120, 182, FLOOR), 1.5, 2.4, 154, { cluster: 3, skip: 0.2 }),
		ink:
			outline(facade, { w: 1.8, heavy: 1.2, seed: 160, centre: [119, 160] }) +
			outline(board, { w: 1.4, heavy: 1, seed: 161 }) +
			outline(awning, { w: 1.5, heavy: 1, seed: 162 }) +
			seams +
			outline(pane, { w: 1.4, heavy: 1, seed: 163 }) +
			line(dome, { w: 1.3, heavy: 1, seed: 164 }) +
			line(mouth, { w: 1.2, heavy: 0.8, seed: 165 }) +
			bricks +
			outline(door, { w: 1.4, heavy: 1, seed: 166 }) +
			outline(ellipse(204, 222, 2.5, 2.5, 10), { w: 1, seed: 167 }) +
			outline(loaf, { w: 1.2, heavy: 0.8, seed: 168 }) +
			[70, 82, 94].map((x, i) => stroke([[x - 3, 48], [x + 3, 40]], { w: 0.9, seed: 169 + i, over: 0.2 })).join('') +
			icon.ink +
			stroke([[30, 186], [172, 187]], { w: 0.6, seed: 175, over: 0.3 }),
		iconWash: icon.paper,
		pin: shape(ellipse(CARD_HOME[0], CARD_HOME[1] - 18, 2.6, 2.6, 10)),
	};
}

/** A small round cake for the sign and the card: two tiers' worth of side, a drip of icing, a cherry. */
function cakeIcon(cx: number, base: number, rx: number, seed: number) {
	const h = rx * 0.9;
	const body: P[] = [[cx - rx, base - h], ...curve([[cx - rx, base - h], [cx, base - h - rx * 0.2], [cx + rx, base - h]], 4), [cx + rx, base], [cx - rx, base]];
	const drip = curve([[cx - rx, base - h + 2], [cx - rx * 0.5, base - h + rx * 0.45], [cx, base - h + 3], [cx + rx * 0.5, base - h + rx * 0.5], [cx + rx, base - h + 2]], 4);
	return {
		paper: shape(body),
		ink: outline(body, { w: 1, heavy: 0.7, seed }) + stroke(drip, { w: 0.8, seed: seed + 1, over: 0.2 }) + outline(ellipse(cx, base - h - rx * 0.35, rx * 0.2, rx * 0.2, 10), { w: 0.8, seed: seed + 2 }),
	};
}

/** The cake: a round layer cake front-on with a cream line, icing drips, a cherry and a number flag on a pick. */
function cakeArt(cx: number, base: number, rx: number, seed: number) {
	const h = rx * 1.05;
	const ry = rx * 0.24;
	const top = base - h;
	const side: P[] = [[cx - rx, top], ...curve([[cx - rx, top + 1], [cx - rx - 0.5, base - h / 2], [cx - rx, base - 2]], 4), ...ellipse(cx, base - 2, rx, ry, 36).filter(([, y]) => y >= base - 2).sort((a, b) => a[0] - b[0]), [cx + rx, base - 2], ...curve([[cx + rx, base - h / 2], [cx + rx, top + 1]], 4)];
	const lid = ellipse(cx, top, rx, ry, 36);
	const drip = curve(Array.from({ length: 9 }, (_, k): P => {
		const x = cx - rx + (k * rx * 2) / 8;
		return [x, top + ry * 0.6 + (k % 2 ? rx * 0.28 : 0) + (k % 3 === 1 ? rx * 0.1 : 0)];
	}), 4);
	const cream = curve([[cx - rx, base - h * 0.45], [cx, base - h * 0.45 + ry * 0.7], [cx + rx, base - h * 0.45]], 6);
	const cherry = ellipse(cx + rx * 0.1, top - ry * 0.6, rx * 0.16, rx * 0.15, 12);
	const pickTop: P = [cx - rx * 0.4, top - rx * 1.05];
	const flag = box(pickTop[0], pickTop[1], pickTop[0] + rx * 0.95, pickTop[1] + rx * 0.62, 2);
	const shade: P[] = [[cx + rx * 0.45, top + ry], [cx + rx, top + 2], [cx + rx, base - 2], [cx + rx * 0.5, base]];
	return {
		paper: shape(side) + shape(lid),
		wash: wash(hull([...side, ...lid]), seed + 1, 3, 3),
		hatch: hatch(shade, 1.2, 2.4, seed + 2, { cluster: 4, skip: 0.15, trim: 0.3 }),
		ink:
			outline(side, { w: 1.4, heavy: 1, seed: seed + 3, centre: [cx, base - h / 2] }) +
			outline(lid, { w: 1.1, heavy: 0.6, seed: seed + 4 }) +
			stroke(drip, { w: 1, seed: seed + 5, over: 0.3 }) +
			stroke(cream, { w: 0.8, seed: seed + 6, over: 0.3 }) +
			outline(cherry, { w: 1, seed: seed + 7 }),
		pick: stroke([[cx - rx * 0.4, top - ry * 0.2], pickTop], { w: 0.9, seed: seed + 8, over: 0.1 }),
		cherry: shape(cherry),
		flag: shape(flag),
		flagInk: outline(flag, { w: 1, seed: seed + 9 }),
		number: [at(pickTop[0] + rx * 0.475), at(pickTop[1] + rx * 0.5)] as P,
		size: at(rx * 0.52),
	};
}

/** The bakery's open cake box on your table: lid folded back, front flap down, a ribbon on the lid. */
function tableArt() {
	const top = box(446, 226, 632, 238);
	const legs = [box(458, 238, 470, FLOOR), box(608, 238, 620, FLOOR)];
	const back = box(470, 150, 610, 226);
	const lid: P[] = [[470, 150], [610, 150], [618, 112], [478, 112]];
	const flap = box(470, 226, 610, 254);
	const bow = [ellipse(534, 128, 10, 6, 14), ellipse(554, 128, 10, 6, 14)];
	return {
		wood: shape(top) + legs.map((leg) => shape(leg)).join(''),
		kraft: shape(back) + shape(lid) + shape(flap),
		hatch: hatch(box(590, 150, 610, 226), 1.3, 2.4, 210, { cluster: 3, skip: 0.2 }) + hatch(flap, 0.3, 3, 211, { cluster: 4, skip: 0.4, trim: 0.4 }) + legs.map((leg, i) => hatch(leg, 1.4, 2.6, 212 + i, { cluster: 3 })).join('') + hatch(ellipse(540, FLOOR + 3, 92, 6, 24), 0.1, 2.4, 214, { cluster: 4, skip: 0.2 }),
		ink:
			outline(top, { w: 1.6, heavy: 1.1, seed: 220 }) +
			legs.map((leg, i) => outline(leg, { w: 1.3, heavy: 1, seed: 221 + i })).join('') +
			outline(back, { w: 1.3, heavy: 0.9, seed: 223 }) +
			outline(lid, { w: 1.3, heavy: 0.9, seed: 224 }) +
			outline(flap, { w: 1.4, heavy: 1, seed: 225 }) +
			stroke([[544, 112], [544, 150]], { w: 2, seed: 226, over: 0.2 }) +
			bow.map((b, i) => line(loop(b), { w: 1, seed: 227 + i })).join(''),
	};
}

/** Your oven, front-on: hob edge, the knob you press, the timer dial, the door with its window, and the clip the recipe card hangs from. */
function ovenArt() {
	const body = box(270, 118, 420, 294, 4);
	const hob = box(266, 112, 424, 122, 2);
	const panel = box(276, 128, 414, 160, 3);
	const door = box(278, 166, 412, 288, 4);
	const pane = box(298, 190, 392, 270, 6);
	const handle = box(298, 172, 392, 178, 3);
	const knob = ellipse(298, 144, 13, 13, 24);
	const dial = ellipse(392, 144, 11, 11, 22);
	const clip: P[] = [[CARD_HERE[0] - 6, 40], [CARD_HERE[0] + 6, 40], [CARD_HERE[0] + 5, 52], [CARD_HERE[0] - 5, 52]];
	const heat = [330, 352, 374].map((x, i) => stroke(curve([[x, 104], [x + 5, 94], [x - 4, 84], [x + 4, 74], [x, 64]], 5), { w: 1, seed: 330 + i, over: 0.3 })).join('');
	return {
		paper: shape(body) + shape(door),
		slab: shape(hob) + shape(panel),
		glass: shape(pane),
		hatch: hatch(box(400, 122, 420, 294), 1.35, 2.4, 301, { cluster: 3, skip: 0.15 }) + hatch(pane, 0.75, 2.2, 302, { cluster: 5, skip: 0.1, trim: 0.15 }) + hatch(ellipse(345, FLOOR + 3, 86, 6, 24), 0.1, 2.4, 303, { cluster: 4, skip: 0.2 }),
		ink:
			outline(body, { w: 1.8, heavy: 1.3, seed: 310, centre: [345, 200] }) +
			outline(hob, { w: 1.4, heavy: 1, seed: 311 }) +
			outline(panel, { w: 1.2, heavy: 0.8, seed: 312 }) +
			outline(door, { w: 1.5, heavy: 1.1, seed: 313 }) +
			outline(pane, { w: 1.3, heavy: 0.9, seed: 314 }) +
			outline(handle, { w: 1.2, seed: 315 }) +
			outline(dial, { w: 1.1, seed: 316 }) +
			[0, 1, 2, 3].map((k) => {
				const a = (k / 4) * Math.PI * 2 - Math.PI / 2;
				return stroke([[392 + Math.cos(a) * 8, 144 + Math.sin(a) * 8], [392 + Math.cos(a) * 10.5, 144 + Math.sin(a) * 10.5]], { w: 0.8, seed: 317 + k, over: 0.1 });
			}).join('') +
			[288, 402].map((x, i) => stroke([[x, 294], [x, 300]], { w: 1.8, seed: 322 + i, over: 0.1 })).join('') +
			outline(clip, { w: 1.1, seed: 324 }) +
			stroke([[CARD_HERE[0], 20], [CARD_HERE[0], 40]], { w: 1, seed: 325, over: 0.2 }),
		heat,
		knob: shape(knob),
		knobInk: outline(knob, { w: 1.3, heavy: 0.9, seed: 340 }) + stroke([[298, 144], [298, 134]], { w: 2, seed: 341, over: 0.1 }),
		knobCentre: [at(298), at(144)] as P,
		hand: stroke([[392, 145], [392, 136]], { w: 1.3, seed: 342, over: 0.1 }),
		dialCentre: [at(392), at(144)] as P,
		hint: stroke(curve([[232, 214], [244, 186], [266, 164], [280, 156]], 6), { w: 1.1, seed: 343, over: 0.4 }) + stroke([[270, 152], [282, 155], [276, 166]], { w: 1.1, seed: 344, over: 0.3 }),
	};
}

/** The recipe card, drawn at the bakery: the cake on it is the one both ovens make. */
function cardArt() {
	const [cx, cy] = CARD_HOME;
	const card = box(cx - 30, cy - 20, cx + 30, cy + 22, 2);
	const icon = cakeIcon(cx - 16, cy + 12, 9, 410);
	const lines = [cy - 8, cy, cy + 8].map((y, i) => stroke(curve([[cx - 2, y], [cx + 6, y - 1.5], [cx + 14, y + 1], [cx + 22, y - 0.5]], 4), { w: 0.8, seed: 420 + i, over: 0.2 })).join('');
	return {
		paper: shape(card),
		iconWash: icon.paper,
		ink: outline(card, { w: 1.3, heavy: 0.9, seed: 400 }) + icon.ink + lines + stroke(curve([[cx - 24, cy - 13], [cx - 16, cy - 15], [cx - 8, cy - 13]], 3), { w: 1, seed: 430, over: 0.2 }),
		shadow: hatch(box(cx - 26, cy + 22, cx + 32, cy + 26), 0.1, 1.6, 440, { cluster: 4, skip: 0.2 }),
		travel: [at(CARD_HERE[0] - CARD_HOME[0]), at(CARD_HERE[1] - CARD_HOME[1])] as P,
	};
}

/** The whole figure, frozen into bakery.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		ground: groundArt(),
		bakery: bakeryArt(),
		table: tableArt(),
		oven: ovenArt(),
		card: cardArt(),
		cake: cakeArt(540, 228, 44, 500),
		baking: cakeArt(345, 266, 30, 600),
		glow: shape(box(298, 190, 392, 270, 6)),
		glowWash: wash(box(300, 192, 390, 268, 6), 700, 2, 3),
		hit: { x: 266 / W, y: 108 / H, w: 158 / W, h: 194 / H },
	};
}
