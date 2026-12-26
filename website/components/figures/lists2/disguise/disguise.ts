// The lineup room again, wider for a door on the right, with the witness's desk in front holding a tray, and the fake glasses-nose-and-moustache.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke } from '../lineup/pen.ts';
import type { P } from '../lineup/pen.ts';
import { SUSPECTS, type SuspectId } from '../lineup/model.ts';

const ROOM = 560;
export const W = 680;
export const H = 420;
const SPOT = ROOM / SUSPECTS.length;
const CX = SPOT / 2;
const FLOOR = 300;
const DESK = 344;
const TOP = 40;
const DOOR = { x0: 584, y0: 90, x1: 664, y1: FLOOR + 2 };
const TRAY = { x0: 226, y0: 352, x1: 354, y1: 414 };

function wallArt() {
	const marks = Array.from({ length: 11 }, (_, i) => FLOOR - 20 - i * 20);
	const ruled = (odd: number) => marks.filter((_, i) => i % 2 === odd).map((y, i) => shape([[6, y], [W / 2, y + ((i % 3) - 1) * 0.5], [W - 6, y + 0.3]], false)).join('');
	const ticks = marks.flatMap((y, i) => (i % 2 ? [] : [stroke([[2, y], [14, y]], { w: 1.4, seed: 5120 + i, over: 0.2 })])).join('');
	const floor: P[] = [[0, FLOOR], [W, FLOOR], [W, DESK], [0, DESK]];
	const tape = SUSPECTS.map((_, k) => stroke([[SPOT * k + CX - 26, FLOOR + 14], [SPOT * k + CX + 26, FLOOR + 13]], { w: 2.4, seed: 5160 + k, over: 0.4 })).join('');
	const guides = SUSPECTS.slice(1).map((_, k) => shape([[SPOT * (k + 1), 60], [SPOT * (k + 1), FLOOR]], false)).join('');
	return {
		paper: shape(box(0, 0, W, FLOOR)),
		band: hatch(box(0, 0, W, 56), -0.9, 6, 5102, { cluster: 4, skip: 0.55, trim: 0.5 }),
		ruled: ruled(0),
		ruledThin: ruled(1),
		ink: ticks + line([[0, 56], [W, 57]], { w: 1.6, heavy: 0.8, seed: 5103, over: 1 }) + line([[0, FLOOR], [W, FLOOR + 1]], { w: 1.8, heavy: 1, seed: 5104, over: 1 }),
		floor: hatch(floor, 2.7, 5, 5105, { cluster: 4, skip: 0.4, trim: 0.45 }),
		tape,
		guides,
		numbers: SUSPECTS.map((_, k) => at(SPOT * k + CX)),
		numberY: at(44),
	};
}

/** The witness's desk across the front, its edge and a little grain. */
function deskArt() {
	const top = box(-4, DESK, W + 4, H + 4);
	const grain = [362, 380, 398, 412].map((y, k) => stroke(curve([[20 + k * 30, y], [W / 2, y + 2 - k], [W - 30, y - 1]], 4), { w: 0.7, seed: 5210 + k, over: 0.4 })).join('');
	return {
		top: shape(top),
		ink: line([[-4, DESK], [W + 4, DESK + 1]], { w: 2, heavy: 1.2, seed: 5201, over: 1 }) + grain,
		tone: hatch(box(0, DESK + 2, W, DESK + 10), 0.25, 2.2, 5202, { cluster: 4, skip: 0.3 }),
	};
}

/** The door at the end of the room: a frame, the dark doorway behind, and the leaf with two panels and a pink knob. */
function doorArt() {
	const { x0, y0, x1, y1 } = DOOR;
	const frame = box(x0, y0, x1, y1);
	const opening = box(x0 + 6, y0 + 6, x1 - 6, y1);
	const panels = [box(x0 + 14, y0 + 18, x1 - 14, y0 + 92, 3), box(x0 + 14, y0 + 112, x1 - 14, y1 - 18, 3)];
	const knob = ellipse(x1 - 17, y0 + 104, 5, 5, 16);
	return {
		view: [at(x0), at(y0), at(x1 - x0), at(y1 - y0)].join(' '),
		hinge: at(x0 + 6) + 'px',
		frame: shape(frame),
		frameInk: outline(frame, { w: 1.6, heavy: 1.1, seed: 5301, centre: [(x0 + x1) / 2, (y0 + y1) / 2] }) + outline(opening, { w: 1.1, seed: 5302 }, false),
		opening: shape(opening),
		leaf: shape(opening),
		leafInk: outline(opening, { w: 1.4, heavy: 1, seed: 5303 }) + panels.map((pts, k) => outline(pts, { w: 1, seed: 5304 + k })).join(''),
		leafTone: hatch([[x1 - 18, y0 + 8], [x1 - 7, y0 + 8], [x1 - 7, y1], [x1 - 18, y1]], 1.3, 2.4, 5306, { cluster: 3, skip: 0.2 }),
		knob: shape(knob),
		knobInk: outline(knob, { w: 1, seed: 5307 }),
	};
}

/** The tray on the desk: a shallow box seen from above the front lip. */
function trayArt() {
	const { x0, y0, x1, y1 } = TRAY;
	const rim = box(x0, y0, x1, y1, 8);
	const floor = box(x0 + 8, y0 + 6, x1 - 8, y1 - 12, 5);
	return {
		view: [at(x0 - 6), at(y0 - 6), at(x1 - x0 + 12), at(y1 - y0 + 12)].join(' '),
		rim: shape(rim),
		floor: shape(floor),
		ink: outline(rim, { w: 1.6, heavy: 1.2, seed: 5401, centre: [(x0 + x1) / 2, y0 + 10] }) + outline(floor, { w: 1, seed: 5402 }),
		tone: hatch([[x0 + 4, y1 - 12], [x1 - 4, y1 - 12], [x1 - 4, y1 - 2], [x0 + 4, y1 - 2]], 0.2, 2, 5403, { cluster: 4, skip: 0.2 }) + hatch(box(x0 + 10, y0 + 8, x0 + 24, y1 - 14), 1.2, 2.2, 5404, { cluster: 3, skip: 0.3 }),
		kit: 'transform: translate(' + at((x0 + x1) / 2) + 'px, ' + at(y0 + 22) + 'px)',
	};
}

/** The fake glasses, nose and moustache, drawn `k` times face size about the bridge of the nose. */
function kitArt(k: number, seed: number) {
	const z = (pts: P[]): P[] => pts.map(([x, y]) => [x * k, y * k]);
	const pen = (w: number, n: number) => ({ w: w * Math.sqrt(k), seed: seed + n, over: 0.2, wobble: 0.25 * k });
	const rim = (x: number) => z(ellipse(x, 0, 5.6, 5, 22));
	const nose: P[] = z(curve([[-1.6, -1], [-2.4, 4], [-4.4, 7.4], [-2.2, 9.8], [2.2, 9.8], [4.4, 7.4], [2.4, 4], [1.6, -1]], 3));
	const tash: P[] = z(curve([[-13, 13], [-9, 9.4], [-3, 9.8], [0, 11], [3, 9.8], [9, 9.4], [13, 13], [8, 15.4], [3, 13.6], [0, 14.6], [-3, 13.6], [-8, 15.4], [-13, 13]], 3));
	const brow = (x: number, n: number) => stroke(z(curve([[x - 5.5, -6.5], [x, -9.5], [x + 5.5, -7]], 3)), pen(2.2, n));
	const ring = (pts: P[]) => [...pts, pts[0] as P, pts[1] as P];
	return {
		nose: shape(nose),
		dark: shape(tash) + brow(-6.6, 0) + brow(6.6, 1),
		ink:
			stroke(ring(rim(-6.6)), pen(1.1, 2)) +
			stroke(ring(rim(6.6)), pen(1.1, 3)) +
			stroke(z(curve([[-1.2, -0.8], [0, -1.8], [1.2, -0.8]], 3)), pen(0.9, 4)) +
			stroke(z([[-12.2, -0.8], [-15.4, -2.2]]), pen(0.9, 5)) +
			stroke(z([[12.2, -0.8], [15.4, -2.2]]), pen(0.9, 6)) +
			stroke(ring(nose), pen(0.8, 7)) +
			line(tash, { w: 0.6 * Math.sqrt(k), seed: seed + 8, over: 0.2, wobble: 0.25 * k }),
	};
}

/** Where each man's eyes sit in his box, copied from the lineup's own drawing so the glasses land on them. */
const EYES: Record<SuspectId, P> = {
	hat: [CX, 110],
	moustache: [CX, 161],
	stripes: [CX, 135],
	curls: [CX, 121],
	bowler: [CX, 153],
};

const pc = (v: number) => Math.round(v * 100000) / 1000 + '%';

/** Where the line, the door, the tray and the dragged kit sit over the wall, as CSS custom properties. */
function layout(): string {
	return [
		['room', pc(ROOM / W)],
		['row-top', pc(TOP / H)],
		['row-h', pc((DESK - TOP) / H)],
		['door-l', pc(DOOR.x0 / W)],
		['door-t', pc(DOOR.y0 / H)],
		['door-w', pc((DOOR.x1 - DOOR.x0) / W)],
		['door-h', pc((DOOR.y1 - DOOR.y0) / H)],
		['tray-l', pc((TRAY.x0 - 6) / W)],
		['tray-t', pc((TRAY.y0 - 6) / H)],
		['tray-w', pc((TRAY.x1 - TRAY.x0 + 12) / W)],
		['tray-h', pc((TRAY.y1 - TRAY.y0 + 12) / H)],
		['kit-w', pc(72 / W)],
	]
		.map(([name, value]) => '--' + name + ':' + value)
		.join(';');
}

/** The whole figure, frozen into disguise.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		box: [0, at(TOP), at(SPOT), at(DESK - TOP)].join(' '),
		layout: layout(),
		wall: wallArt(),
		desk: deskArt(),
		door: doorArt(),
		tray: trayArt(),
		kit: kitArt(1, 5500),
		bigKit: kitArt(2.1, 5520),
		held: [at(-36), at(-24), at(72), at(60)].join(' '),

		faces: Object.fromEntries(SUSPECTS.map(({ id }) => [id, 'transform: translate(' + at(EYES[id][0]) + 'px, ' + at(EYES[id][1]) + 'px)'])) as Record<SuspectId, string>,
	};
}
