// A phone drawn front-on with a to-do app on its screen, the parts of one list line (grip, box, tick, strike), and the app's cat beside its bowl, fed and unfed.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { stroke as rawStroke } from '../../ink/ink.ts';
import { TODOS } from './model.ts';

export const W = 320;
export const H = 640;
/** The list on the screen, in phone units: where it starts, its width and one line's height. */
export const LIST = { x: 24, y: 130, w: 268, row: 82 };
const SCREEN = box(24, 22, 292, 614, 34);
/** Where a line's grip ends and how far its hit area reaches left past the list, in line units. */
const GRIP = 48;
const BLEED = 22;

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

function phoneArt() {
	const body = box(10, 8, 306, 628, 46);
	const shadow: P[] = [[306, 60], [318, 74], [318, 636], [60, 640], [40, 628], [292, 628], [306, 610]];
	const notch = box(128, 32, 188, 46, 7);
	const battery = box(246, 38, 270, 50, 3);
	const bars = [0, 1, 2].map((k) => box(214 + k * 7, 48 - k * 4 - 4, 218 + k * 7, 50)).map((b) => shape(b)).join('');
	const buttons = [[120, 150], [166, 196]].map(([a, b], k) => stroke([[7, a ?? 0], [7, b ?? 0]], { w: 3.2, seed: 9040 + k, over: 0.4 })).join('') + stroke([[309, 150], [309, 214]], { w: 3.2, seed: 9043, over: 0.4 });
	const listTop = LIST.y - 6;
	return {
		body: shape(body),
		screen: shape(SCREEN),
		shadow: hatch(shadow, 1.1, 3, 9001, { cluster: 4, skip: 0.25, trim: 0.5 }),
		bezel: hatch([[12, 60], [24, 60], [24, 590], [12, 590]], 1.4, 2.6, 9002, { cluster: 3, skip: 0.3 }) + hatch([[292, 60], [304, 60], [304, 590], [292, 590]], 1.4, 2.2, 9003, { cluster: 4, skip: 0.1 }),
		ink:
			outline(body, { w: 2.6, heavy: 1.8, seed: 9010, centre: [W / 2, H / 2] }) +
			stroke(loop(SCREEN), { w: 1.1, heavy: 0.4, seed: 9011, centre: [W / 2, H / 2], over: 0.5 }) +
			outline(battery, { w: 0.9, seed: 9012 }) +
			stroke([[272, 42], [272, 46]], { w: 1.6, seed: 9013, over: 0.2 }) +
			buttons +
			stroke([[118, 600], [160, 601], [202, 600]], { w: 2.4, seed: 9014, over: 0.3 }) +
			line([[40, listTop], [W / 2, listTop + 0.8], [276, listTop]], { w: 1.4, heavy: 0.6, seed: 9015 }),
		dark: shape(notch) + shape(box(249, 41, 263, 47, 1)) + bars,
		guides: shape([[24, LIST.y], [292, LIST.y]], false) + shape([[24, LIST.y + LIST.row * 4], [292, LIST.y + LIST.row * 4]], false),
		time: { x: at(46), y: at(50) },
		title: { x: at(42), y: at(106) },
	};
}

/** One list line, in its own units: the grip it is dragged by, the box, the tick and its wash, the rule under it, and the card it lifts on while held. */
function rowArt() {
	const { w, row: h } = LIST;
	const square = box(52, 26, 80, 54, 4);
	const tick: P[] = curve([[54, 38], [61, 46], [66, 52], [74, 36], [86, 18]], 4);
	const card = box(4, 2, w - 4, h - 2, 8);
	const lift: P[] = [[w - 4, 10], [w + 2, 16], [w + 2, h + 4], [14, h + 4], [8, h - 2], [w - 4, h - 2]];
	const dots = [13, 23].flatMap((x) => [29, 41, 53].map((y) => shape(ellipse(x, y, 2.4, 2.7, 10)))).join('');
	return {
		width: at(w),
		height: at(h),
		grip: dots,
		box: outline(square, { w: 1.5, heavy: 1, seed: 9101, centre: [66, 40] }),
		tick: stroke(tick, { w: 3.4, heavy: 1.2, seed: 9102, over: 0.8 }),
		wash: wash(box(48, 22, 86, 58, 8), 9103, 3, 3),
		rule: line([[14, h - 1], [w / 2, h - 0.4], [w - 12, h - 1.2]], { w: 0.9, seed: 9104 }),
		card: shape(card),
		cardEdge: line(loop(card), { w: 0.8, seed: 9105 }),
		lift: hatch(lift, 1.1, 2.4, 9106, { cluster: 4, skip: 0.2 }),
		/** The gap before the words, as a share of the part of the line right of the grip. */
		words: Math.round(((94 - GRIP) / (w - GRIP)) * 1000) / 10,
		/** The grip's hit area, as shares of the line's width: it reaches out over the screen's margin so a finger finds it. */
		gripLeft: Math.round((-BLEED / w) * 1000) / 10,
		gripWidth: Math.round(((GRIP + BLEED) / w) * 1000) / 10,
		gripEnd: Math.round((GRIP / w) * 1000) / 10,
	};
}

/** The pen line through a finished job, drawn in a 100 by 10 box and stretched over whatever words it crosses. */
function strikeArt() {
	return rawStroke(curve([[-2, 6.2], [30, 5.2], [70, 5.6], [102, 4.4]], 6), { w: 1.8, heavy: 0.5, seed: 9201, over: 0.6 });
}

/** The app's cat sitting on the floor, turned to its bowl on the right; one set of eyes for fed, one for staring at nothing. */
function catArt() {
	const head: P[] = ellipse(126, 512, 22, 19, 30);
	const ear = (x: number, lean: number): P[] => [[x - 9, 500], [x + lean, 478], [x + 9, 498]];
	const back: P[] = curve([[110, 528], [96, 548], [90, 572], [96, 596]], 6);
	const chest: P[] = curve([[138, 530], [142, 556], [140, 580], [134, 596]], 6);
	const bodyFill: P[] = [...back, [134, 596], ...chest.slice().reverse()];
	const tail: P[] = curve([[96, 594], [70, 596], [58, 584], [64, 566]], 6);
	const leg = stroke([[126, 572], [124, 595]], { w: 1.3, seed: 9311, over: 0.3 });
	const rim = ellipse(212, 572, 34, 7, 30);
	const bowl: P[] = [[178, 572], [186, 596], [238, 596], [246, 572]];
	const kibble = [[198, 568], [206, 565], [214, 563], [222, 565], [230, 568], [204, 570], [218, 569], [210, 566]].map(([x, y]) => shape(ellipse(x ?? 0, y ?? 0, 3.4, 2.6, 8))).join('');
	const mound: P[] = [...arc(212, 572, 24, 10, Math.PI, Math.PI * 2, 14)];
	return {
		fill: shape(head) + shape(bodyFill) + shape(ear(112, -4)) + shape(ear(138, 4)),
		ink:
			outline(head, { w: 1.6, heavy: 1.2, seed: 9301, centre: [126, 512] }) +
			line(ear(112, -4), { w: 1.4, seed: 9302 }) +
			line(ear(138, 4), { w: 1.4, seed: 9303 }) +
			line(back, { w: 1.6, heavy: 1, seed: 9304 }) +
			line(chest, { w: 1.5, seed: 9305 }) +
			line(tail, { w: 1.6, heavy: 0.8, seed: 9306 }) +
			leg +
			shape(ellipse(144, 518, 2.6, 2, 8)) +
			[[-1, 0], [1, 1]].map(([d, k]) => stroke([[150, 520 + (d ?? 0) * 3], [168, 516 + (d ?? 0) * 6]], { w: 0.7, seed: 9320 + (k ?? 0), over: 0.2 })).join('') +
			line([[150, 596], [212, 597], [270, 596]], { w: 1.2, seed: 9307 }) +
			outline(loop(rim), { w: 1.4, heavy: 0.8, seed: 9308 }) +
			line([[178, 572], [186, 596], [238, 596], [246, 572]], { w: 1.5, heavy: 1, seed: 9309 }),
		tone: hatch([[100, 540], [112, 532], [110, 590], [96, 594]], 1.2, 2.2, 9330, { cluster: 3, skip: 0.2 }) + hatch(bowl, 1.3, 2.4, 9331, { cluster: 3, skip: 0.25 }) + hatch([[60, 600], [250, 600], [246, 606], [64, 606]], 0.1, 3, 9332, { cluster: 4, skip: 0.3 }),
		bowlFill: shape(bowl),
		full: { mound: shape(mound), kibble, ink: line(mound, { w: 1, seed: 9340 }) },
		empty: { hollow: hatch(ellipse(212, 573, 28, 4.5, 20), 0.1, 1.5, 9341, { cluster: 3 }) },
		fed: {
			eyes: [130, 141].map((x, k) => stroke(arc(x, 510, 4, 3, Math.PI * 1.1, Math.PI * 1.9, 6), { w: 1.4, seed: 9350 + k, over: 0.2 })).join(''),
			mouth: stroke(curve([[138, 524], [142, 527], [147, 523]], 3), { w: 1, seed: 9352, over: 0.2 }),
		},
		hungry: {
			eyes: [129, 142].map((x, k) => outline(ellipse(x, 511, 5, 6, 14), { w: 1.1, seed: 9360 + k })).join('') + [131.5, 144.5].map((x) => shape(ellipse(x, 514.5, 2.4, 2.8, 10))).join(''),
			brows: [129, 142].map((x, k) => stroke([[x - 5, 501 + k * 0.5], [x + 4, 503 - k]], { w: 1, seed: 9363 + k, over: 0.2 })).join(''),
			mouth: stroke(curve([[138, 528], [142.5, 525.5], [147, 528]], 3), { w: 1.1, seed: 9362, over: 0.2 }),
		},
	};
}

/** The whole figure, frozen into ticked.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		list: {
			left: Math.round((LIST.x / W) * 10000) / 100,
			top: Math.round((LIST.y / H) * 10000) / 100,
			width: Math.round((LIST.w / W) * 10000) / 100,
			height: Math.round(((LIST.row * TODOS.length) / H) * 10000) / 100,
		},
		phone: phoneArt(),
		row: rowArt(),
		strike: strikeArt(),
		cat: catArt(),
		todos: TODOS.map(({ id, text }) => ({ id, text, move: `Move ${text}` })),
	};
}
