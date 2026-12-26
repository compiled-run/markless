// A hand-drawn map of two towns split by a river, each with houses 10, 12 and 14 on Elm Street, a signpost and a pillar box, and a letter lying on the map below.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { TOWNS, type Town } from './model.ts';

export const W = 1200;
export const H = 780;
const STREET = 330;
/** The letter as it lies on the map. */
const LETTER = { x0: 420, y0: 572, x1: 780, y1: 766 };

const place = (x0: number, y0: number, x1: number, y1: number) => {
	const pc = (v: number, of: number) => Math.round((v / of) * 10000) / 100 + '%';
	return `left:${pc(x0, W)};top:${pc(y0, H)};width:${pc(x1 - x0, W)};height:${pc(y1 - y0, H)}`;
};

/** A box in design units as CSS that pins an element over the same spot of the letter. */
const onLetter = (x0: number, y0: number, x1: number, y1: number) => {
	const w = LETTER.x1 - LETTER.x0;
	const h = LETTER.y1 - LETTER.y0;
	const pc = (v: number, of: number) => Math.round((v / of) * 10000) / 100 + '%';
	return `left:${pc(x0 - LETTER.x0, w)};top:${pc(y0 - LETTER.y0, h)};width:${pc(x1 - x0, w)};height:${pc(y1 - y0, h)}`;
};

const view = (x0: number, y0: number, x1: number, y1: number) => [at(x0), at(y0), at(x1 - x0), at(y1 - y0)].join(' ');

/** The move that carries the letter's middle to a point at a scale, in its own size, for CSS `translate`. */
function stop(x: number, y: number) {
	const cx = (LETTER.x0 + LETTER.x1) / 2;
	const cy = (LETTER.y0 + LETTER.y1) / 2;
	const pc = (v: number) => Math.round(v * 1000) / 10 + '%';
	return pc((x - cx) / (LETTER.x1 - LETTER.x0)) + ' ' + pc((y - cy) / (LETTER.y1 - LETTER.y0));
}

function tree(x: number, y: number, r: number, seed: number) {
	const crown: P[] = Array.from({ length: 40 }, (_, i) => {
		const a = (i / 40) * Math.PI * 2;
		const bump = 1 + 0.12 * Math.sin(a * 5 + seed);
		return [x + Math.cos(a) * r * bump, y + Math.sin(a) * r * 0.9 * bump];
	});
	const shadeSide: P[] = crown.filter(([px, py]) => px > x - r * 0.1 && py > y - r * 0.4);
	return {
		fill: shape(crown),
		ink: outline(crown, { w: 1.3, heavy: 1, seed }) + stroke([[x, y + r * 0.85], [x + 1, y + r * 1.35]], { w: 1.6, seed: seed + 1, over: 0.2 }),
		tone: hatch(shadeSide.length > 2 ? shadeSide : crown, 1.0, 3.2, seed + 2, { cluster: 3, skip: 0.3, trim: 0.4 }),
	};
}

function house(cx: number, half: number, wall: number, peak: number, seed: number) {
	const walls = box(cx - half, STREET - wall, cx + half, STREET);
	const roof: P[] = [[cx - half - 14, STREET - wall + 4], [cx, STREET - wall - peak], [cx + half + 14, STREET - wall + 4]];
	const doorW = half * 0.28;
	const door = box(cx - doorW, STREET - wall * 0.5, cx + doorW, STREET, 3);
	const pane = half * 0.26;
	const windows = [-1, 1].map((side) => box(cx + side * half * 0.58 - pane, STREET - wall * 0.78, cx + side * half * 0.58 + pane, STREET - wall * 0.5));
	const chimney = box(cx + half * 0.45, STREET - wall - peak * 0.85, cx + half * 0.7, STREET - wall - peak * 0.35);
	return {
		walls: shape(walls),
		roof: shape(roof) + shape(chimney),
		ink:
			outline(walls, { w: 1.6, heavy: 1.2, seed, centre: [cx, STREET - wall / 2] }) +
			outline(roof, { w: 1.8, heavy: 1.2, seed: seed + 1 }) +
			outline(chimney, { w: 1.2, seed: seed + 2 }) +
			outline(door, { w: 1.3, seed: seed + 3 }) +
			windows.map((w, k) => outline(w, { w: 1.1, seed: seed + 4 + k }) + stroke([[((w[0]?.[0] ?? 0) + (w[1]?.[0] ?? 0)) / 2, w[0]?.[1] ?? 0], [((w[0]?.[0] ?? 0) + (w[1]?.[0] ?? 0)) / 2, w[2]?.[1] ?? 0]], { w: 0.8, seed: seed + 6 + k, over: 0.2 })).join(''),
		tone: hatch(roof, 0.5, 3, seed + 8, { cluster: 4, skip: 0.2, trim: 0.3 }) + hatch(box(cx + half * 0.55, STREET - wall + 2, cx + half, STREET), 1.4, 3.6, seed + 9, { cluster: 3, skip: 0.3, trim: 0.4 }),
		dark: shape(door),
		paint: wash(walls, seed + 10, 4, 4),
		doorAt: place(cx - doorW, STREET - wall * 0.5, cx + doorW, STREET - wall * 0.2),
	};
}

function pillarBox(cx: number, seed: number) {
	const body = box(cx - 36, 420, cx + 36, 540, 4);
	const dome: P[] = [...curve([[cx - 42, 424], [cx - 36, 396], [cx, 384], [cx + 36, 396], [cx + 42, 424]], 6)];
	const slot = box(cx - 22, 446, cx + 22, 454, 3);
	const foot = box(cx - 44, 536, cx + 44, 552, 3);
	const plate = box(cx - 20, 470, cx + 20, 500, 2);
	return {
		fill: shape(body) + shape([...dome, [cx + 42, 428], [cx - 42, 428]]) + shape(foot),
		ink:
			outline(body, { w: 1.8, heavy: 1.4, seed, centre: [cx, 480] }) +
			line([...dome, [cx - 42, 426]], { w: 1.8, heavy: 1, seed: seed + 1 }) +
			outline(foot, { w: 1.6, heavy: 1, seed: seed + 2 }) +
			outline(plate, { w: 1, seed: seed + 4 }),
		dark: shape(slot),
		tone: hatch(box(cx + 14, 428, cx + 36, 536), 1.4, 3, seed + 3, { cluster: 3, skip: 0.15, trim: 0.25 }),
		shadow: hatch(ellipse(cx + 16, 556, 60, 8, 20), 0.1, 2.4, seed + 5, { cluster: 4, skip: 0.2 }),
		view: view(cx - 75, 372, cx + 75, 562),
		at: place(cx - 75, 372, cx + 75, 562),
		slot: [cx, 450] as P,
	};
}

function townArt(id: Town, cx: number, seed: number) {
	const toward = id === 'oakby' ? 1 : -1;
	const homes = [house(cx - 170, 42, 70, 40, seed + 10), house(cx, 62, 92, 58, seed + 30), house(cx + 170, 42, 70, 40, seed + 50)];
	const twelve = homes[1] ?? homes[0];
	const street = box(cx - 250, STREET, cx + 250, STREET + 40);
	const dashes = [-4, -3, -2, -1, 0, 1, 2, 3].map((k) => stroke([[cx + k * 60 + 10, STREET + 20], [cx + k * 60 + 38, STREET + 20.5]], { w: 1.2, seed: seed + 80 + k + 4, over: 0.2 })).join('');
	const board = box(cx - 140, 40, cx + 140, 106, 6);
	const posts = [-90, 90].map((d) => box(cx + d - 6, 104, cx + d + 6, 176));
	const tag = box(cx - 112, 118, cx + 112, 160, 6);
	const trees = (id === 'oakby' ? [[56, 150, 26], [520, 214, 24], [96, 470, 34], [250, 492, 28]] : [[1144, 150, 26], [680, 214, 24], [1104, 470, 34], [950, 492, 28]]).map(([x, y, r], k) => tree(x ?? 0, y ?? 0, r ?? 0, seed + 100 + k * 5));
	const box_ = pillarBox(cx + toward * 190, seed + 120);
	const twelveCx = cx;
	return {
		id,
		fill: homes.map((h) => h.walls).join('') + trees.map((t) => t.fill).join('') + shape(board) + posts.map((p) => shape(p)).join(''),
		roofs: homes.map((h) => h.roof).join(''),
		paint: twelve?.paint ?? '',
		twelve: twelve?.ink ?? '',
		street: shape(street),
		ink:
			[homes[0], homes[2]].map((h) => h?.ink ?? '').join('') +
			line([[cx - 250, STREET], [cx + 250, STREET + 1]], { w: 1.5, heavy: 0.8, seed: seed + 70 }) +
			line([[cx - 250, STREET + 40], [cx + 250, STREET + 41]], { w: 1.5, heavy: 0.8, seed: seed + 71 }) +
			dashes +
			trees.map((t) => t.ink).join('') +
			outline(board, { w: 2, heavy: 1.4, seed: seed + 72, centre: [cx, 73] }) +
			posts.map((p, k) => outline(p, { w: 1.4, seed: seed + 73 + k })).join(''),
		tone: homes.map((h) => h.tone).join('') + trees.map((t) => t.tone).join('') + hatch(box(cx + 100, 44, cx + 138, 104), 1.4, 3.4, seed + 76, { cluster: 3, skip: 0.3, trim: 0.4 }),
		dark: homes.map((h) => h.dark).join(''),
		tag: shape(tag),
		tagInk: outline(tag, { w: 1.4, seed: seed + 77 }) + stroke([[cx, 106], [cx, 118]], { w: 1, seed: seed + 78, over: 0.2 }),
		postbox: box_,
		boardAt: place(cx - 140, 40, cx + 140, 106),
		tagAt: place(cx - 112, 118, cx + 112, 160),
		numbers: homes.map((h, k) => ({ n: String(10 + k * 2), at: h.doorAt })),
		door: [twelveCx, STREET - 24] as P,
	};
}

function mapArt() {
	const river: P[] = curve([[598, 0], [620, 120], [586, 250], [612, 380], [590, 520], [606, 640], [596, H]], 8);
	const banks = [-16, 16].map((d, k) => line(river.map(([x, y]) => [x + d, y]), { w: 1.4, heavy: 0.6, seed: 7000 + k }));
	const water: P[] = [...river.map(([x, y]): P => [x - 16, y]), ...river.slice().reverse().map(([x, y]): P => [x + 16, y])];
	const roadTop: P[] = curve([[540, STREET + 6], [575, 420], [600, 452], [625, 420], [660, STREET + 6]], 8);
	const roadBottom: P[] = curve([[540, STREET + 40], [570, 448], [600, 486], [630, 448], [660, STREET + 40]], 8);
	const bridge = [-1, 1].map((s, k) => stroke([[578, 469 + s * 21], [622, 469 + s * 21]], { w: 2, seed: 7010 + k, over: 0.6 })).join('');
	const compass = ellipse(80, 700, 28, 28, 30);
	const needle: P[] = [[80, 666], [90, 700], [80, 734], [70, 700]];
	const fields = [
		box(140, 590, 260, 700),
		box(270, 576, 390, 690),
		box(150, 712, 380, 764),
		box(810, 576, 930, 690),
		box(940, 590, 1060, 700),
		box(820, 712, 1050, 764),
	].map((f, k) => ({ f, k }));
	const folds = shape([[400, 0], [400, H]], false) + shape([[800, 0], [800, H]], false) + shape([[0, 390], [W, 390]], false);
	return {
		paper: shape(box(0, 0, W, H)),
		folds,
		water: shape(water),
		road: shape([...roadTop, ...roadBottom.slice().reverse()]),
		ink: banks.join('') + line(roadTop, { w: 1.4, seed: 7003 }) + line(roadBottom, { w: 1.4, seed: 7004 }) + bridge + outline(compass, { w: 1.2, seed: 7005 }) + outline(needle, { w: 1, seed: 7006 }),
		dark: shape([[80, 666], [90, 700], [70, 700]]),
		fields: fields.map(({ f }) => shape(f)).join(''),
		fieldInk: fields.map(({ f, k }) => outline(f, { w: 1.1, seed: 7020 + k })).join(''),
		furrows: fields.map(({ f, k }) => hatch(f, k % 2 ? 0.5 : -0.4, 7, 7030 + k, { cluster: 6, skip: 0.1, trim: 0.1 })).join(''),
		tone: hatch(water, 1.57, 5, 7008, { cluster: 3, skip: 0.4, trim: 0.5 }),
		north: [at(80), at(656)] as P,
	};
}

function letterArt() {
	const { x0, y0, x1, y1 } = LETTER;
	const edge = box(x0, y0, x1, y1, 6);
	const stamp = box(x1 - 78, y0 + 16, x1 - 18, y0 + 86, 2);
	const postmark = [0, 1, 2].map((k) => stroke(curve([[x1 - 150, y0 + 34 + k * 14], [x1 - 125, y0 + 28 + k * 14], [x1 - 100, y0 + 38 + k * 14], [x1 - 80, y0 + 32 + k * 14]], 4), { w: 0.9, seed: 7110 + k, over: 0.3 })).join('');
	const lines = [0, 1].map((k) => stroke([[x0 + 60, y0 + 140 + k * 40], [x1 - 70, y0 + 141 + k * 40]], { w: 0.8, seed: 7120 + k, over: 0.4 })).join('');
	const mid = (x0 + x1) / 2;
	const flap: P[] = [[x0 + 4, y0 + 4], [mid, y0 + 104], [x1 - 4, y0 + 4]];
	const seal = ellipse(mid, y0 + 100, 22, 22, 24);
	const code = box(mid - 120, y0 + 130, mid + 120, y1 - 16, 5);
	const stampBox = box(x0 + 26, y0 + 14, x1 - 26, y0 + 104, 6);
	return {
		view: view(x0, y0, x1, y1),
		at: place(x0, y0, x1, y1),
		paper: shape(edge),
		front: outline(edge, { w: 1.8, heavy: 1.4, seed: 7101, centre: [mid, (y0 + y1) / 2] }) + outline(stamp, { w: 1.2, seed: 7102 }) + postmark + lines,
		stamp: shape(stamp),
		back: outline(edge, { w: 1.8, heavy: 1.4, seed: 7103, centre: [mid, (y0 + y1) / 2] }) + line(flap, { w: 1.5, heavy: 0.8, seed: 7104 }) + outline(code, { w: 1.3, seed: 7106 }),
		seal: shape(seal),
		sealInk: outline(seal, { w: 1.2, seed: 7105 }),
		backTone: hatch(flap, 0.6, 4, 7107, { cluster: 3, skip: 0.4, trim: 0.5 }),
		returned: outline(stampBox, { w: 2.4, seed: 7108 }) + outline(box(x0 + 34, y0 + 22, x1 - 34, y0 + 96, 4), { w: 1.2, seed: 7109 }),
		addressAt: onLetter(x0 + 30, y0 + 98, x1 - 30, y0 + 146),
		houseAt: onLetter(x0 + 30, y0 + 146, x1 - 30, y0 + 182),
		fromAt: onLetter(x0 + 20, y0 + 14, x0 + 200, y0 + 50),
		codeAt: onLetter(mid - 120, y0 + 130, mid + 120, y1 - 16),
		returnAt: onLetter(x0 + 34, y0 + 22, x1 - 34, y0 + 96),
	};
}

/** The whole figure, frozen into elm-street.art.ts. */
export function drawing() {
	const xs: Record<Town, number> = { oakby: 290, fenwick: 910 };
	const towns = TOWNS.map((town, k) => ({ ...town, ...townArt(town.id, xs[town.id], 8000 + k * 300) }));
	const [oakby, fenwick] = towns;
	const slot = (town: typeof oakby) => (town ? stop(town.postbox.slot[0], town.postbox.slot[1]) : '0 0');
	return {
		box: view(0, 0, W, H),
		map: mapArt(),
		towns,
		letter: letterArt(),
		stops: `--oakby-box:${slot(oakby)};--fenwick-box:${slot(fenwick)};--oakby-house:${oakby ? stop(oakby.door[0], oakby.door[1]) : '0 0'}`,
	};
}

/** The text of elm-street.art.ts, as the test freezes it. */
export const frozen = (art: ReturnType<typeof drawing>) => `// Written by elm-street.test.ts from elm-street.ts. Run the figure tests with -u to refresh.
import type { drawing } from './elm-street.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
