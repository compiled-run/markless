// The lineup wall with a door on its left, five painted number plates, and take 1's made-up men, each with a sigh of relief drawn ready on his face.
import { drawing as lineup, SPOT, TOP } from '../lineup/lineup.ts';
import { wash as rawWash } from '../../ink/ink.ts';
import { at, box, curve, ellipse, hatch, line, outline, S, shape, stroke } from '../lineup/pen.ts';
import type { P } from '../lineup/pen.ts';
import { NEWCOMER, START_IDS } from './model.ts';

/** The strip of wall the door stands in, left of spot 1. */
export const DOOR = 128;
export const W = DOOR + SPOT * 5;
export const H = 340;
export const FLOOR = 300;
/** The painted band the numbers sit in. */
export const BAND = 76;
const CX = SPOT / 2;
const LINTEL = 92;

function wallArt() {
	const marks = Array.from({ length: 10 }, (_, i) => FLOOR - 20 - i * 20).filter((y) => y > BAND + 6);
	const ruled = (odd: number) => marks.filter((_, i) => i % 2 === odd).map((y, i) => shape([[DOOR + 4, y], [DOOR + SPOT * 2.5, y + ((i % 3) - 1) * 0.5], [W - 6, y + 0.3]], false)).join('');
	const ticks = marks.flatMap((y, i) => (i % 2 ? [] : [stroke([[DOOR + 2, y], [DOOR + 14, y]], { w: 1.4, seed: 4120 + i, over: 0.2 })])).join('');
	const tape = Array.from({ length: 5 }, (_, k) => {
		const x = DOOR + SPOT * k + CX;
		return stroke([[x - 26, FLOOR + 14], [x + 26, FLOOR + 13]], { w: 2.4, seed: 4160 + k, over: 0.4 });
	}).join('');
	const guides = Array.from({ length: 5 }, (_, k) => shape([[DOOR + SPOT * k, BAND + 4], [DOOR + SPOT * k, FLOOR]], false)).join('');
	return {
		paper: shape(box(0, 0, W, FLOOR)),
		band: hatch(box(0, 0, W, BAND), -0.9, 6, 4102, { cluster: 4, skip: 0.55, trim: 0.5 }),
		ruled: ruled(0),
		ruledThin: ruled(1),
		ink: ticks + line([[0, BAND], [W, BAND + 1]], { w: 1.6, heavy: 0.8, seed: 4103, over: 1 }) + line([[0, FLOOR], [W, FLOOR + 1]], { w: 1.8, heavy: 1, seed: 4104, over: 1 }),
		floor: hatch([[0, FLOOR], [W, FLOOR], [W, H], [0, H]], 2.7, 5, 4105, { cluster: 4, skip: 0.4, trim: 0.45 }),
		tape,
		guides,
	};
}

/** A painted plate with its number, drawn in a box one spot wide and the band tall. */
function plateArt() {
	const plate = box(CX - 30, 12, CX + 30, BAND - 10, 12);
	return {
		view: [0, 0, at(SPOT), at(BAND)].join(' '),
		fill: shape(plate),
		ink: outline(plate, { w: 1.4, heavy: 1, seed: 4201 }),
		x: at(CX),
		y: at(BAND - 19),
	};
}

/** The door in its frame: a pink leaf hinged on the left, a dark glass pane, a knob. */
function doorArt() {
	const [x0, x1] = [16, DOOR - 16];
	const frame = box(x0, LINTEL, x1, FLOOR);
	const leaf = box(x0 + 7, LINTEL + 7, x1 - 7, FLOOR);
	const pane = box(x0 + 22, LINTEL + 24, x1 - 22, LINTEL + 74, 3);
	const knob = ellipse(x1 - 20, 206, 5, 5, 14);
	const top = LINTEL - 6;
	return {
		view: [0, at(top), at(DOOR), at(FLOOR - top)].join(' '),
		frame: outline(frame, { w: 1.6, heavy: 1, seed: 4301 }) + stroke([[x0 - 6, LINTEL - 2], [x1 + 6, LINTEL - 3]], { w: 2.2, seed: 4302, over: 0.6 }),
		opening: hatch(leaf, 0.8, 2.6, 4309, { cluster: 3, skip: 0.05 }) + hatch(leaf, -0.7, 3.2, 4310, { cluster: 3, skip: 0.2 }),
		jamb: hatch([[x0, LINTEL], [x0 + 7, LINTEL + 7], [x0 + 7, FLOOR], [x0, FLOOR]], 1.2, 2.2, 4303, { cluster: 3 }),
		leaf: shape(leaf),
		leafInk: outline(leaf, { w: 1.3, heavy: 0.9, seed: 4304 }) + outline(pane, { w: 1.1, seed: 4305 }) + outline(box(x0 + 22, LINTEL + 100, x1 - 22, FLOOR - 22, 3), { w: 0.9, seed: 4306 }),
		pane: shape(pane),
		glare: stroke([[x0 + 30, LINTEL + 64], [x0 + 46, LINTEL + 34]], { w: 1.4, seed: 4307, over: 0.3 }),
		knob: shape(knob),
		knobInk: outline(knob, { w: 0.9, seed: 4308 }),
	};
}

/** Where each man's face is, in his own box, so the sigh sits on it. */
const FACES: Record<string, { cy: number; rx: number; ry: number }> = {
	hat: { cy: 112, rx: 12, ry: 16 },
	moustache: { cy: 165, rx: 15, ry: 15 },
	stripes: { cy: 137, rx: 13, ry: 15 },
	curls: { cy: 124, rx: 13, ry: 16 },
	bowler: { cy: 155, rx: 13, ry: 15 },
};

/** A bead of sweat flicked off the temple and a puff of breath let out: "phew", without the word. */
function relief(id: string, seed: number) {
	const face = FACES[id] ?? { cy: 140, rx: 13, ry: 15 };
	const [x, y] = [CX + face.rx + 9, face.cy - face.ry * 0.6];
	const drop: P[] = [[x, y - 11], ...curve([[x + 5.5, y - 1], [x + 5, y + 4], [x, y + 7], [x - 5, y + 4], [x - 5.5, y - 1]], 3), [x, y - 11]];
	const [px, py] = [CX - face.rx - 4, face.cy + 7];
	const puff = [-7, 0, 7].map((d, i) => stroke(curve([[px, py + d * 0.3], [px - 9, py + d], [px - 18, py + d * 1.6]], 3), { w: 1.8, seed: seed + i, over: 0.3 })).join('');
	return {
		sweat: shape(drop),
		sigh: outline(drop, { w: 1.1, seed: seed + 5 }) + puff,
	};
}

/** A loose yellow wash on the floor at a man's feet, shown while he stands forward. */
function pool(): string {
	const feet = ellipse(CX, FLOOR + 1, 44, 11, 28).map(([x, y]): P => [x * S, y * S]);
	return rawWash(feet, 4501, 2.5 * S, 3 * S);
}

/** The whole figure, frozen into newcomer.art.ts. */
export function drawing() {
	const base = lineup();
	const view = [0, at(TOP), at(SPOT), at(H - TOP)].join(' ');
	const lit = pool();
	const men = base.suspects.map(({ id, who, fill, kraft, ink, dark, tone, shadow }, k) => ({ id, who, view, lit, fill, kraft, ink, dark, tone, shadow, ...relief(id, 4400 + k * 10) }));
	const pick = (id: string) => {
		const man = men.find((one) => one.id === id);
		if (!man) throw new Error(`No man drawn for ${id}`);
		return man;
	};
	const pct = (v: number, of: number) => `${Math.round((v / of) * 100000) / 1000}%`;
	return {
		width: at(W),
		height: at(H),
		layout: `--door:${pct(DOOR, W)};--band:${pct(BAND, H)};--top:${pct(TOP, H)};--lintel:${pct(LINTEL - 6, H)};--door-height:${pct(FLOOR - LINTEL + 6, H)}`,
		door: doorArt(),
		wall: wallArt(),
		plate: plateArt(),
		start: START_IDS.map(pick),
		newcomer: pick(NEWCOMER),
	};
}
