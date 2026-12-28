// The lineup room again, wider for a light switch on the wall, with the viewing-glass ledge in front, the witness's pointing arm, and each man's frightened face.
import { wash as rawWash } from '../../ink/ink.ts';
import { at, box, curve, ellipse, hatch, line, outline, S, shape, stroke } from '../lineup/pen.ts';
import type { P } from '../lineup/pen.ts';
import { SUSPECTS, type SuspectId } from '../lineup/model.ts';

const ROOM = 560;
export const W = 650;
export const H = 420;
const SPOT = ROOM / SUSPECTS.length;
const CX = SPOT / 2;
const FLOOR = 300;
const GLASS = 340;
const TOP = 40;

function wallArt() {
	const marks = Array.from({ length: 11 }, (_, i) => FLOOR - 20 - i * 20);
	const ruled = (odd: number) => marks.filter((_, i) => i % 2 === odd).map((y, i) => shape([[6, y], [W / 2, y + ((i % 3) - 1) * 0.5], [W - 6, y + 0.3]], false)).join('');
	const ticks = marks.flatMap((y, i) => (i % 2 ? [] : [stroke([[2, y], [14, y]], { w: 1.4, seed: 4120 + i, over: 0.2 })])).join('');
	const floor: P[] = [[0, FLOOR], [W, FLOOR], [W, GLASS], [0, GLASS]];
	const tape = SUSPECTS.map((_, k) => stroke([[SPOT * k + CX - 26, FLOOR + 14], [SPOT * k + CX + 26, FLOOR + 13]], { w: 2.4, seed: 4160 + k, over: 0.4 })).join('');
	const guides = SUSPECTS.slice(1).map((_, k) => shape([[SPOT * (k + 1), 60], [SPOT * (k + 1), FLOOR]], false)).join('');
	return {
		paper: shape(box(0, 0, W, FLOOR)),
		band: hatch(box(0, 0, W, 56), -0.9, 6, 4102, { cluster: 4, skip: 0.55, trim: 0.5 }),
		ruled: ruled(0),
		ruledThin: ruled(1),
		ink: ticks + line([[0, 56], [W, 57]], { w: 1.6, heavy: 0.8, seed: 4103, over: 1 }) + line([[0, FLOOR], [W, FLOOR + 1]], { w: 1.8, heavy: 1, seed: 4104, over: 1 }),
		floor: hatch(floor, 2.7, 5, 4105, { cluster: 4, skip: 0.4, trim: 0.45 }),
		tape,
		guides,
		numbers: SUSPECTS.map((_, k) => at(SPOT * k + CX)),
		numberY: at(44),
	};
}

/** The ledge under the viewing glass, a few streaks of reflection on the glass, and the dim room the witness stands in. */
function glassArt() {
	const ledge = box(-4, GLASS, W + 4, GLASS + 16);
	const below: P[] = [[0, GLASS + 16], [W, GLASS + 16], [W, H], [0, H]];
	const glint = (x: number, k: number) => stroke([[x, GLASS - 6], [x + 70, 70]], { w: 1.8 - k * 0.7, seed: 4200 + x, over: 0.5 });
	return {
		ledge: shape(ledge),
		ledgeInk: outline(ledge, { w: 1.6, heavy: 1.2, seed: 4210, centre: [W / 2, GLASS + 4] }),
		ledgeTone: hatch(box(0, GLASS + 9, W, GLASS + 16), 0.3, 2.4, 4211, { cluster: 4, skip: 0.3 }),
		below: hatch(below, -0.8, 4.6, 4212, { cluster: 4, skip: 0.5, trim: 0.5 }),
		glints: glint(20, 0) + glint(40, 1) + glint(380, 0) + glint(398, 1),
	};
}

/** A light switch on the wall: a plate with two screws, the slot, and the pink lever drawn up (on). */
function switchArt() {
	const x0 = 576;
	const y0 = 120;
	const plate = box(x0, y0, x0 + 60, y0 + 96, 6);
	const slot = box(x0 + 21, y0 + 28, x0 + 39, y0 + 68, 3);
	const lever = box(x0 + 22, y0 + 26, x0 + 38, y0 + 48, 4);
	const screw = (y: number, k: number) => outline(ellipse(x0 + 30, y, 3.4, 3.4, 12), { w: 0.9, seed: 4230 + k }) + stroke([[x0 + 27.5, y + 1.5], [x0 + 32.5, y - 1.5]], { w: 0.8, seed: 4232 + k, over: 0.2 });
	return {
		view: [at(x0 - 4), at(y0 - 4), at(68), at(104)].join(' '),
		plate: shape(plate),
		plateInk: outline(plate, { w: 1.5, heavy: 1.1, seed: 4220, centre: [x0 + 30, y0 + 48] }) + screw(y0 + 12, 0) + screw(y0 + 84, 1),
		plateTone: hatch([[x0 + 50, y0 + 6], [x0 + 58, y0 + 8], [x0 + 58, y0 + 94], [x0 + 50, y0 + 92]], 1.2, 2.2, 4224, { cluster: 3, skip: 0.2 }),
		slot: shape(slot),
		lever: shape(lever),
		leverInk: outline(lever, { w: 1.2, heavy: 0.8, seed: 4225 }) + stroke([[x0 + 25, y0 + 30], [x0 + 35, y0 + 30]], { w: 0.8, seed: 4226, over: 0.3 }),
		travel: at(20),
	};
}

/** The witness's arm from the foreground: a sleeve, a fist and one finger pointing up, drawn about x = 0 inside a box one spot wide. */
function armArt() {
	const big = (pts: P[]): P[] => pts.map(([x, y]) => [x * 1.4, H - (H - y) * 1.4]);
	const sleeve = big(curve([[-22, H + 6], [-17, 396], [-15, 384], [15, 382], [17, 396], [24, H + 6]], 3));
	const cuff = big(box(-16, 377, 16, 388, 3));
	const fist = big(box(-13, 350, 14, 380, 7));
	const finger = big(box(-5, 318, 5, 356, 5));
	const thumb = big(curve([[13, 360], [19, 356], [19, 366], [12, 370]], 3));
	return {
		view: [at(-SPOT / 2), at(FLOOR - 20), at(SPOT), at(H - FLOOR + 20)].join(' '),
		kraft: shape(sleeve) + shape(cuff),
		paper: shape(fist) + shape(finger) + shape(thumb),
		ink:
			line(sleeve, { w: 1.6, heavy: 1, seed: 4301 }) +
			outline(cuff, { w: 1.3, seed: 4302 }) +
			outline(fist, { w: 1.6, heavy: 1, seed: 4303, centre: [0, 365] }) +
			outline(finger, { w: 1.5, heavy: 0.8, seed: 4304, centre: [0, 334] }) +
			line(thumb, { w: 1.2, seed: 4305 }) +
			stroke(big(curve([[-3, 323], [0, 321], [3, 323]], 3)), { w: 0.9, seed: 4306, over: 0.2 }) +
			[358, 366, 373].map((y, k) => stroke(big([[-11, y], [-4, y + 0.5]]), { w: 0.9, seed: 4307 + k, over: 0.2 })).join(''),
		tone: hatch(big([[6, 352], [14, 356], [13, 378], [5, 379]]), 1.2, 2, 4311, { cluster: 3, skip: 0.15 }) + hatch(big([[6, 388], [16, 386], [22, H], [8, H]]), 1.25, 2.4, 4312, { cluster: 3, skip: 0.2 }),
	};
}

type Face = { cy: number; rx: number; eyes: number; gap: number; mouth: number; glasses: boolean; lips: boolean };

/** Where each man's face sits in his box, copied from the lineup's own drawing so the fright lands on his features. */
const FACES: Record<SuspectId, Face> = {
	hat: { cy: 112, rx: 12, eyes: 110, gap: 5, mouth: 121, glasses: false, lips: true },
	moustache: { cy: 165, rx: 15, eyes: 161, gap: 6, mouth: 177, glasses: false, lips: false },
	stripes: { cy: 137, rx: 13, eyes: 135, gap: 5, mouth: 145.5, glasses: false, lips: true },
	curls: { cy: 124, rx: 13, eyes: 121, gap: 7, mouth: 133, glasses: true, lips: true },
	bowler: { cy: 155, rx: 13, eyes: 153, gap: 5, mouth: 164.5, glasses: false, lips: true },
};

/** A frightened face over a man's own: wide eyes, brows shot up, an open mouth, beads of sweat, a tremble each side, and a yellow wash behind his head. */
function fright(face: Face, seed: number) {
	const { cy, rx, eyes, gap, mouth, glasses, lips } = face;
	const sides = [CX - gap, CX + gap];
	const brow = (x: number, side: number, k: number) => stroke(curve([[x - 5, eyes - 7.5 + side * 2], [x, eyes - 10.5], [x + 5, eyes - 7.5 - side * 2]], 3), { w: 1.3, seed: seed + k, over: 0.2 });
	const patches = glasses ? [] : sides.map((x) => ellipse(x, eyes - 1, 4.8, 5, 16));
	const whites = glasses ? [] : sides.map((x) => ellipse(x, eyes, 3.8, 4, 14));
	const bead = (x: number, y: number, r: number): P[] => curve([[x, y - 2.4 * r], [x + r, y], [x, y + r], [x - r, y], [x, y - 2.4 * r]], 3);
	const beads = [bead(CX + rx + 3, eyes, 2.4), bead(CX - rx - 2, eyes + 6, 1.8)];
	const tremble = (side: number, k: number) =>
		[0, 1].map((n) => stroke(curve([[CX + side * (rx + 6 + n * 4), cy - 8 + n * 2], [CX + side * (rx + 8.5 + n * 4), cy - 2], [CX + side * (rx + 6 + n * 4), cy + 4 - n * 2]], 3), { w: 1 - n * 0.25, seed: seed + 10 + k * 2 + n, over: 0.3 })).join('');
	const glow = ellipse(CX + 2, cy + 4, rx + 17, rx + 22, 24);
	return {
		wash: rawWash(glow.map(([x, y]) => [x * S, y * S] as P), seed + 15, 1.2 * S, 3 * S),
		cover: [...patches, ...(lips ? [ellipse(CX, mouth - 1, 5.5, 3, 14)] : []), ...whites, ...beads].map((pts) => shape(pts)).join(''),
		ink:
			sides.map((x, k) => brow(x, k ? 1 : -1, k)).join('') +
			whites.map((pts, k) => outline(pts, { w: 0.9, seed: seed + 3 + k })).join('') +
			beads.map((pts, k) => line(pts, { w: 0.8, seed: seed + 6 + k })).join('') +
			tremble(-1, 0) +
			tremble(1, 1),
		dark: [...(glasses ? [] : sides.map((x) => ellipse(x, eyes + 0.5, 1.4, 1.4, 8))), ellipse(CX, mouth, 3.2, 4.4, 14)].map((pts) => shape(pts)).join(''),
	};
}

const pc = (v: number) => Math.round(v * 100000) / 1000 + '%';

/** Where the line, the darkness, the arm and the switch sit over the wall, as CSS custom properties. */
function layout(): string {
	return [
		['room', pc(ROOM / W)],
		['row-top', pc(TOP / H)],
		['row-h', pc((GLASS - TOP) / H)],
		['glass', pc(GLASS / H)],
		['arm-w', pc(SPOT / W)],
		['arm-top', pc((FLOOR - 20) / H)],
		['arm-h', pc((H - FLOOR + 20) / H)],
		['switch-l', pc(572 / W)],
		['switch-t', pc(116 / H)],
		['switch-w', pc(68 / W)],
		['switch-h', pc(104 / H)],
	]
		.map(([name, value]) => '--' + name + ':' + value)
		.join(';');
}

/** The whole figure, frozen into lights.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		box: [0, at(TOP), at(SPOT), at(GLASS - TOP)].join(' '),
		layout: layout(),
		wall: wallArt(),
		glass: glassArt(),
		lightSwitch: switchArt(),
		arm: armArt(),
		fright: Object.fromEntries(SUSPECTS.map(({ id }, k) => [id, fright(FACES[id], 4400 + k * 20)])) as Record<SuspectId, ReturnType<typeof fright>>,
	};
}
