// A street of three town houses and a lamp post, with a cottage from another file standing between them, drawn front-on with the sky over all of it.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';

export const W = 680;
export const H = 410;
const SHEET = box(6, 40, 674, 404, 4);
const PAVEMENT = 318;
const HOUSES = [146, 258, 552];
const HOUSE_W = 108;
const POST = 54;
const COTTAGE = { x0: 380, x1: 536, top: 128, wall: 238, mid: 458 };

const txt = ([x, y]: P) => ({ x: at(x), y: at(y) });

/** A file tab standing up from its sheet, open along the bottom where it joins. */
function tab(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const r = 7;
	const body: P[] = [[x0, y1], ...arc(x0 + r, y0 + r, r, r, Math.PI, Math.PI * 1.5, 5), ...arc(x1 - r, y0 + r, r, r, Math.PI * 1.5, Math.PI * 2, 5), [x1, y1]];
	return { paper: shape(body), ink: line(body, { w: 1.8, heavy: 1, seed, over: 1 }) };
}

function street() {
	const sky = box(8, 42, 672, PAVEMENT);
	const road = box(8, 348, 672, 402);
	const dashes = Array.from({ length: 9 }, (_, k) => 30 + k * 76).map((x, k) => stroke([[x, 376], [x + 36, 376.5]], { w: 2.2, seed: 5020 + k, over: 0.3 })).join('');
	return {
		tab: tab(6, 8, 186, 40, 5001),
		tabText: txt([20, 30]),
		paper: shape(SHEET),
		ink:
			outline(SHEET, { w: 2.4, heavy: 1.4, seed: 5002 }) +
			line([[8, PAVEMENT], [672, PAVEMENT + 1]], { w: 2.2, heavy: 1, seed: 5003, over: 0.5 }) +
			line([[8, 346], [672, 345]], { w: 1.6, heavy: 1, seed: 5004, over: 0.5 }) +
			dashes,
		slabs: Array.from({ length: 12 }, (_, k) => 40 + k * 56).map((x) => shape([[x, PAVEMENT + 2], [x - 4, 345]], false)).join(''),
		road: hatch(road, 0.12, 6, 5005, { cluster: 5, skip: 0.45, trim: 0.5 }),
		sky: shape(sky),
		dusk: hatch(sky, 0.55, 2.8, 5006, { cluster: 5, skip: 0.1, trim: 0.2 }) + hatch(sky, -0.75, 3.6, 5007, { cluster: 4, skip: 0.25, trim: 0.3 }),
		pencil: shape([[0, 112], [680, 112]], false) + shape([[0, 160], [680, 160]], false) + shape([[COTTAGE.mid, 90], [COTTAGE.mid, 330]], false),
	};
}

function sun() {
	const c: P = [632, 82];
	const rays = Array.from({ length: 10 }, (_, k) => {
		const a = (k / 10) * Math.PI * 2 + 0.2;
		return stroke([[c[0] + Math.cos(a) * 25, c[1] + Math.sin(a) * 25], [c[0] + Math.cos(a) * 35, c[1] + Math.sin(a) * 35]], { w: 1.4, seed: 5040 + k, over: 0.3 });
	}).join('');
	return { fill: shape(ellipse(c[0], c[1], 18, 18, 24)), ink: outline(ellipse(c[0], c[1], 18, 18, 24), { w: 1.6, heavy: 1, seed: 5039 }) + rays };
}

function moon() {
	const outer = arc(632, 82, 22, 22, Math.PI * 0.35, Math.PI * 1.65, 22);
	const inner = arc(644, 78, 18, 20, Math.PI * 1.5, Math.PI * 0.5, 18);
	const crescent = [...outer, ...inner.slice(1)];
	const star = (x: number, y: number, r: number, seed: number) => stroke([[x - r, y], [x + r, y]], { w: 1.2, seed, over: 0.2 }) + stroke([[x, y - r], [x, y + r]], { w: 1.2, seed: seed + 1, over: 0.2 });
	const stars = [[96, 66, 6], [240, 82, 5], [330, 58, 7], [540, 62, 5], [470, 98, 4], [180, 120, 4], [660, 150, 4]].map(([x = 0, y = 0, r = 0], k) => star(x, y, r, 5060 + k * 2)).join('');
	return { fill: shape(crescent), ink: outline(crescent, { w: 1.6, heavy: 1, seed: 5059 }), stars };
}

type Pane = { glass: string; ink: string; left: string; right: string; folds: string };

function pane(x0: number, y0: number, x1: number, y1: number, seed: number): Pane {
	const xm = (x0 + x1) / 2;
	const half = (from: number, to: number) => {
		const hem: P[] = curve([[to, y1 - 1], [(from + to) / 2, y1 - 3], [from, y1 - 1]], 4);
		return [[from, y0 + 1], [to, y0 + 1], ...hem] as P[];
	};
	const folds = [x0 + 5, xm - 5, xm + 5, x1 - 5].map((x, k) => stroke([[x, y0 + 4], [x + (k % 2 ? -1 : 1), y1 - 4]], { w: 0.8, seed: seed + 10 + k, over: 0.2 })).join('');
	return {
		glass: shape(box(x0, y0, x1, y1)),
		ink:
			outline(box(x0 - 3, y0 - 3, x1 + 3, y1 + 3, 1.5), { w: 1.6, heavy: 1.1, seed }) +
			stroke([[x0 - 6, y1 + 5], [x1 + 6, y1 + 5]], { w: 2.2, seed: seed + 1, over: 0.4 }) +
			stroke([[x0 + 6, y1 - 10], [x0 + 14, y0 + 8]], { w: 0.8, seed: seed + 2, over: 0.2 }),
		left: shape(half(x0, xm)),
		right: shape(half(x1, xm)),
		folds,
	};
}

function townHouse(x: number, k: number) {
	const seed = 5100 + k * 100;
	const wall = box(x, 160, x + HOUSE_W, PAVEMENT);
	const roof: P[] = [[x - 7, 162], [x + HOUSE_W / 2, 112 - k * 4], [x + HOUSE_W + 7, 162]];
	const chimney = box(x + 76, 112, x + 90, 146);
	const door = box(x + 66, 248, x + 94, PAVEMENT - 1, 2);
	const panes = [pane(x + 16, 182, x + 46, 222, seed + 20), pane(x + 62, 182, x + 92, 222, seed + 40), pane(x + 16, 252, x + 46, 290, seed + 60)];
	const shade: P[] = [[x + HOUSE_W - 16, 162], [x + HOUSE_W, 162], [x + HOUSE_W, PAVEMENT], [x + HOUSE_W - 16, PAVEMENT]];
	return {
		fill: shape(chimney) + shape(roof) + shape(wall),
		door: shape(door),
		ink:
			outline(chimney, { w: 1.5, heavy: 1, seed: seed + 1 }) +
			outline(roof, { w: 2, heavy: 1.2, seed: seed + 2 }) +
			outline(wall, { w: 2.2, heavy: 1.3, seed: seed + 3 }) +
			outline(door, { w: 1.6, heavy: 1, seed: seed + 4 }) +
			outline(ellipse(x + 88, 286, 2.4, 2.4, 10), { w: 1, seed: seed + 5 }) +
			stroke([[x + 62, PAVEMENT - 1], [x + 98, PAVEMENT - 1]], { w: 2, seed: seed + 6, over: 0.4 }),
		tone:
			hatch(roof, 0.35 + k * 0.1, 3.4, seed + 7, { cluster: 4, skip: 0.2, trim: 0.3 }) +
			hatch(shade, 1.3, 4.6, seed + 8, { cluster: 4, skip: 0.35, trim: 0.4 }) +
			Array.from({ length: 6 }, (_, r) => shape([[x + 2, 172 + r * 26], [x + HOUSE_W - 2, 172.5 + r * 26]], false)).join(''),
		panes,
	};
}

function cottage() {
	const { x0, x1, top, wall: wy, mid } = COTTAGE;
	const sheet = box(x0, top, x1, PAVEMENT + 4, 4);
	const wall = box(x0 + 20, wy, x1 - 20, PAVEMENT);
	const thatch: P[] = [[x0 + 8, wy + 6], ...curve([[x0 + 8, wy + 6], [x0 + 30, 196], [mid, 162], [x1 - 30, 196], [x1 - 8, wy + 6]], 8), [x0 + 8, wy + 6]];
	const chimney = box(x1 - 52, 164, x1 - 38, 192);
	const arch: P[] = [[mid - 14, PAVEMENT - 1], [mid - 14, 288], ...arc(mid, 288, 14, 14, Math.PI, Math.PI * 2, 10), [mid + 14, PAVEMENT - 1]];
	const left = box(x0 + 30, 252, x0 + 58, 282, 2);
	const right = box(x1 - 58, 252, x1 - 30, 282, 2);
	const cross = (b: P[], seed: number) => {
		const xs = b.map(([x]) => x);
		const ys = b.map(([, y]) => y);
		const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
		const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
		return stroke([[cx, Math.min(...ys)], [cx, Math.max(...ys)]], { w: 1.1, seed, over: 0.2 }) + stroke([[Math.min(...xs), cy], [Math.max(...xs), cy]], { w: 1.1, seed: seed + 1, over: 0.2 });
	};
	const flowers = [x0 + 30, x0 + 44, x1 - 44, x1 - 30].map((x, k) => outline(ellipse(x, PAVEMENT - 6, 4, 4, 10), { w: 1, seed: 5560 + k })).join('');
	return {
		sheet: outline(sheet, { w: 1.6, heavy: 0.8, seed: 5501 }),
		tab: tab(x0, top - 30, x1, top, 5502),
		tabText: txt([x0 + 10, top - 9]),
		fill: shape(chimney) + shape(wall) + shape(thatch),
		door: shape(arch),
		windows: shape(left) + shape(right),
		glow: wash(left, 5510, 2, 1.5) + wash(right, 5511, 2, 1.5),
		ink:
			outline(chimney, { w: 1.5, heavy: 1, seed: 5520 }) +
			outline(wall, { w: 2, heavy: 1.2, seed: 5521 }) +
			outline(thatch, { w: 2.2, heavy: 1.3, seed: 5522 }) +
			line(arch, { w: 1.6, heavy: 1, seed: 5523 }) +
			outline(left, { w: 1.6, heavy: 1, seed: 5524 }) +
			outline(right, { w: 1.6, heavy: 1, seed: 5525 }) +
			cross(left, 5526) +
			cross(right, 5528) +
			flowers,
		tone: hatch(thatch, 1.5, 3, 5530, { cluster: 5, skip: 0.1, trim: 0.35, bow: 1.6 }) + hatch(box(x1 - 40, wy, x1 - 20, PAVEMENT), 1.2, 4, 5531, { cluster: 3, skip: 0.3 }),
	};
}

function lamp() {
	const post = box(POST - 4, 92, POST + 4, PAVEMENT);
	const foot = box(POST - 11, PAVEMENT - 14, POST + 11, PAVEMENT, 2);
	const arm = curve([[POST, 96], [POST + 12, 76], [POST + 34, 78], [POST + 40, 92]], 6);
	const head: P[] = [[POST + 26, 96], [POST + 54, 96], [POST + 50, 124], [POST + 30, 124]];
	const cap: P[] = [[POST + 22, 97], [POST + 40, 86], [POST + 58, 97]];
	const cone: P[] = [[POST + 30, 124], [POST + 50, 124], [POST + 100, PAVEMENT], [POST - 18, PAVEMENT]];
	const plate = box(POST + 6, 132, POST + 86, 160, 3);
	const night = box(POST + 6, 172, POST + 86, 200, 3);
	const casing = box(POST - 20, 242, POST + 20, 298, 5);
	const lever = box(-4, -24, 4, 2, 3);
	return {
		post: shape(post) + shape(foot),
		ink: outline(post, { w: 1.8, heavy: 1.2, seed: 5601 }) + outline(foot, { w: 1.6, heavy: 1, seed: 5602 }) + line(arm, { w: 2.2, heavy: 1, seed: 5603 }) + line(cap, { w: 2, heavy: 1, seed: 5604 }),
		head: shape(head),
		headInk: outline(head, { w: 1.6, heavy: 1, seed: 5605 }) + stroke([[POST + 40, 97], [POST + 40, 123]], { w: 0.9, seed: 5606, over: 0.2 }),
		cone: wash(cone, 5607, 2, 3),
		rays: hatch(cone, 1.45, 7, 5608, { cluster: 3, skip: 0.35, trim: 0.5 }),
		plate: shape(plate),
		plateInk: outline(plate, { w: 1.5, heavy: 1, seed: 5610 }) + stroke([[POST + 4, 146], [POST - 4, 146]], { w: 1.4, seed: 5611, over: 0.2 }),
		plateText: txt([POST + 46, 152]),
		night: shape(night),
		nightInk: outline(night, { w: 1.5, heavy: 1, seed: 5612 }) + stroke([[POST + 24, 160], [POST + 24, 172]], { w: 1, seed: 5613, over: 0.1 }) + stroke([[POST + 68, 160], [POST + 68, 172]], { w: 1, seed: 5614, over: 0.1 }),
		nightText: txt([POST + 46, 192]),
		hit: shape(box(POST - 44, 230, POST + 44, 312, 8)),
		box: shape(casing),
		boxInk: outline(casing, { w: 1.8, heavy: 1.2, seed: 5620 }) + outline(ellipse(POST, 276, 5, 5, 12), { w: 1.2, seed: 5621 }),
		lever: shape(lever),
		leverInk: outline(lever, { w: 1.3, heavy: 0.8, seed: 5622 }),
		pivot: 'translate(' + at(POST) + 'px, ' + at(276) + 'px)',
	};
}

/** The whole figure, frozen into night-street.art.ts. */
export function drawing() {
	const houses = HOUSES.map((x, k) => townHouse(x, k));
	return {
		width: at(W),
		height: at(H),
		street: street(),
		sun: sun(),
		moon: moon(),
		houses: {
			fill: houses.map((h) => h.fill).join(''),
			door: houses.map((h) => h.door).join(''),
			ink: houses.map((h) => h.ink).join(''),
			tone: houses.map((h) => h.tone).join(''),
			glass: houses.flatMap((h) => h.panes.map((p) => p.glass)).join(''),
			frames: houses.flatMap((h) => h.panes.map((p) => p.ink)).join(''),
		},
		curtains: houses.flatMap((h, k) => h.panes.map(({ left, right, folds }, n) => ({ id: `house-${k}-window-${n}`, left, right, folds }))),
		cottage: cottage(),
		lamp: lamp(),
	};
}
