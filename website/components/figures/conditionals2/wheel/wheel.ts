// A talking skull on a post and a dialogue wheel with a stick: what you say picks the one reply the skull gives, and only that reply's bubble is on the page.
import { arc, at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from '../pen.ts';
import type { P } from '../pen.ts';
import { ANSWERS } from './model.ts';
import type { Answer } from './model.ts';

export const W = 600;
export const H = 270;
const GROUND = 256;
const SKULL: P = [140, 120];
export const HUB: P = [462, 140];
export const R_OUT = 104;
export const R_IN = 36;
/** The angle each answer's wedge points at, in radians, screen y down. */
export const ANGLES: Record<Answer, number> = { coin: -Math.PI / 2, sword: (Math.PI * 5) / 6, flower: Math.PI / 6 };

function skullArt() {
	const [cx, cy] = SKULL;
	const cranium = curve([[cx - 26, cy + 34], [cx - 44, cy + 10], [cx - 42, cy - 24], [cx - 14, cy - 44], [cx + 18, cy - 44], [cx + 42, cy - 24], [cx + 44, cy + 10], [cx + 26, cy + 34]], 6);
	const jaw = box(cx - 26, cy + 30, cx + 26, cy + 52, 8);
	const sockets = [cx - 17, cx + 17].map((x) => ellipse(x, cy + 2, 12, 13, 18));
	const nose: P[] = [[cx - 6, cy + 24], [cx + 6, cy + 24], [cx, cy + 14]];
	const teeth = [-15, -5, 5, 15].map((dx, i) => stroke([[cx + dx, cy + 31], [cx + dx, cy + 39]], { w: 0.8, seed: 4130 + i, over: 0.1 })).join('');
	const lowTeeth = [-15, -5, 5, 15].map((dx, i) => stroke([[cx + dx, cy + 33], [cx + dx, cy + 41]], { w: 0.8, seed: 4140 + i, over: 0.1 })).join('');
	const post: P[] = [[cx - 6, cy + 52], [cx + 6, cy + 52], [cx + 6, GROUND], [cx - 6, GROUND]];
	return {
		paper: shape(cranium),
		shade: hatch([[cx + 16, cy - 42], [cx + 46, cy - 10], [cx + 30, cy + 34], [cx + 24, cy]], 1.1, 2.4, 4101, { cluster: 3, skip: 0.15 }),
		sockets: sockets.map((s, i) => hatch(s, 0.8 + i * 0.1, 1.2, 4102 + i, { cluster: 6, skip: 0 }) + hatch(s, -0.7, 1.6, 4104 + i, { cluster: 6, skip: 0.1 })).join('') + hatch(nose, 0.9, 1.2, 4106, { cluster: 4 }),
		ink: outline(cranium, { w: 1.7, heavy: 1.3, seed: 4107 }) + sockets.map((s, i) => outline(s, { w: 1.2, heavy: 0.8, seed: 4108 + i })).join('') + outline(nose, { w: 0.9, seed: 4110 }) + stroke([[cx - 26, cy + 31], [cx + 26, cy + 31]], { w: 1.1, seed: 4111, over: 0.3 }) + teeth,
		jaw: { paper: shape(jaw), ink: outline(jaw, { w: 1.5, heavy: 1.2, seed: 4112 }) + lowTeeth },
		post: { wood: shape(post), hatch: hatch(post, 1.4, 2.2, 4113, { cluster: 3 }), ink: outline(post, { w: 1.2, heavy: 0.9, seed: 4114 }) },
		ground: line(curve([[20, GROUND], [300, GROUND + 1], [580, GROUND - 1]], 6), { w: 1.4, heavy: 0.6, seed: 4115, over: 1 }) + hatch([[30, GROUND + 3], [270, GROUND + 3], [250, GROUND + 14], [50, GROUND + 14]], 2.5, 6, 4116, { cluster: 4, skip: 0.45, trim: 0.5 }),
	};
}

/** The speech bubble: one outline, its tail to the skull's jaw, and where its words sit. */
function bubbleArt() {
	const body = box(214, 26, 356, 84, 18);
	const tail: P[] = [[236, 78], [196, 112], [254, 82]];
	return {
		paper: shape(body) + shape(tail),
		ink: outline(body, { w: 1.4, heavy: 1, seed: 4201 }) + line(tail, { w: 1.2, seed: 4202, over: 0.3 }),
		wash: wash(body, 4203, 2, 3),
		text: pt([285, 63]),
	};
}

function wedge(answer: Answer, seed: number) {
	const a = ANGLES[answer];
	const span = (Math.PI * 2) / 3 - 0.12;
	const [cx, cy] = HUB;
	const outer = arc(cx, cy, R_OUT, R_OUT, a - span / 2, a + span / 2, 18);
	const inner = arc(cx, cy, R_IN + 6, R_IN + 6, a + span / 2, a - span / 2, 8);
	const poly = [...outer, ...inner];
	const c: P = [cx + Math.cos(a) * 72, cy + Math.sin(a) * 72];
	return { poly, c, seed };
}

function iconArt(answer: Answer, [x, y]: P, seed: number) {
	const k = 1.35;
	const m = (pts: P[]): P[] => pts.map(([px, py]) => [x + px * k, y + py * k]);
	if (answer === 'coin') {
		const face = m(ellipse(0, 0, 15, 15, 24));
		return { paper: shape(face), ink: outline(face, { w: 1.4, heavy: 1, seed }) + outline(m(ellipse(0, 0, 10, 10, 18)), { w: 0.8, seed: seed + 1 }) + stroke(m([[0, -6], [0, 6]]), { w: 1.6, seed: seed + 2, over: 0.2 }) };
	}
	if (answer === 'sword') {
		const blade = m([[-3, 6], [-3, -20], [0, -26], [3, -20], [3, 6]]);
		return {
			paper: shape(blade),
			ink: outline(blade, { w: 1.2, heavy: 0.8, seed }) + stroke(m([[-11, 7], [11, 7]]), { w: 2.4, seed: seed + 1, over: 0.2 }) + stroke(m([[0, 8], [0, 18]]), { w: 2.8, seed: seed + 2, over: 0.1 }),
		};
	}
	const petals = [0, 1, 2, 3, 4].map((i) => {
		const t = (i / 5) * Math.PI * 2 - Math.PI / 2;
		return m(ellipse(Math.cos(t) * 8, Math.sin(t) * 8, 6, 6, 12));
	});
	return {
		paper: petals.map((p) => shape(p)).join(''),
		ink: petals.map((p, i) => outline(p, { w: 1, seed: seed + i })).join('') + outline(m(ellipse(0, 0, 4, 4, 10)), { w: 1.1, seed: seed + 6 }) + stroke(m([[2, 13], [6, 26]]), { w: 1.1, seed: seed + 7, over: 0.2 }),
	};
}

function wheelArt() {
	const [cx, cy] = HUB;
	const wedges = ANSWERS.map((answer, i) => {
		const w = wedge(answer, 4300 + i * 20);
		return {
			key: answer,
			answer,
			paper: shape(w.poly),
			ink: outline(w.poly, { w: 1.3, heavy: 0.9, seed: w.seed }),
			wash: wash(w.poly, w.seed + 1, 1.5, 3),
			icon: iconArt(answer, w.c, w.seed + 5),
		};
	});
	const well = ellipse(cx, cy, R_IN, R_IN, 30);
	return {
		wedges,
		well: { paper: shape(well), hatch: hatch(well, 0.9, 2.2, 4390, { cluster: 4, skip: 0.15 }), ink: outline(well, { w: 1.2, heavy: 0.9, seed: 4391 }) },
		pencil: shape(ellipse(cx, cy, R_OUT + 8, R_OUT + 8, 48)),
	};
}

/** The stick's cap, drawn about its own centre so the figure can push it. */
function knobArt() {
	const cap = ellipse(0, 0, 22, 22, 26);
	return {
		paper: shape(cap),
		wash: wash(cap, 4401, 1.5, 1.5),
		ink: outline(cap, { w: 1.5, heavy: 1.2, seed: 4402 }) + outline(ellipse(0, 0, 13, 13, 18), { w: 0.8, seed: 4403 }),
		hit: shape(ellipse(0, 0, 34, 34, 20)),
	};
}

/** The rest-state hint in pencil: a short arrow from the stick toward a wedge. */
function hintArt() {
	const [cx, cy] = HUB;
	const run: P[] = [[cx + 30, cy - 4], [cx + 44, cy - 22], [cx + 46, cy - 40]];
	const tip = run.at(-1)!;
	return line(curve(run, 4), { w: 1, seed: 4501, over: 0.3 }) + stroke([[tip[0] - 7, tip[1] + 6], tip, [tip[0] + 6, tip[1] + 7]], { w: 1, seed: 4502, over: 0.2 });
}

/** The whole figure, frozen into wheel.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		hub: pt(HUB),
		reach: at(R_OUT - 30),
		skull: skullArt(),
		bubble: bubbleArt(),
		wheel: wheelArt(),
		knob: knobArt(),
		hint: hintArt(),
	};
}
