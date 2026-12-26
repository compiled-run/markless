// Two campsites, a lake and a hill, each with a base radio standing on a log, and the hiker's radio held up in front with its channel knob and talk button.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { CAMPS, type Channel } from './model.ts';

export const W = 1200;
export const H = 820;
const GROUND = 560;
const HIKER = 600;
const TIP: P = [680, 330];

/** A box in design units as CSS that pins an element over the same spot of the scene. */
const place = (x0: number, y0: number, x1: number, y1: number) => {
	const pc = (v: number, of: number) => Math.round((v / of) * 10000) / 100 + '%';
	return `left:${pc(x0, W)};top:${pc(y0, H)};width:${pc(x1 - x0, W)};height:${pc(y1 - y0, H)}`;
};

const view = (x0: number, y0: number, x1: number, y1: number) => [at(x0), at(y0), at(x1 - x0), at(y1 - y0)].join(' ');

const loop = (pts: P[]): P[] => [...pts, pts[0] ?? [0, 0]];

function pine(x: number, base: number, tall: number, seed: number) {
	const wide = tall * 0.34;
	const tiers = [0, 1, 2].map((k): P[] => {
		const top = base - tall + k * tall * 0.26;
		const bottom = base - tall * 0.36 + k * tall * 0.2;
		const half = wide * (0.55 + k * 0.25);
		return [[x, top], [x + half, bottom], [x - half, bottom]];
	});
	const trunk = box(x - 3, base - tall * 0.08, x + 3, base);
	return {
		fill: tiers.map((tier) => shape(tier)).join(''),
		ink: tiers.map((tier, k) => outline(tier, { w: 1.5, heavy: 1, seed: seed + k })).join('') + outline(trunk, { w: 1.2, seed: seed + 5 }),
		tone: tiers.map((tier, k) => hatch(tier, 1.1, 3.4, seed + 10 + k, { cluster: 4, skip: 0.3, trim: 0.4 })).join(''),
	};
}

function sceneryArt() {
	const shore: P[] = curve([[0, 302], [140, 298], [300, 306], [460, 300], [600, 308]], 6);
	const lake: P[] = [...shore, [600, 392], [420, 398], [200, 390], [0, 396]];
	const ripples = Array.from({ length: 14 }, (_, k) => {
		const x = 30 + ((k * 137) % 540);
		const y = 322 + ((k * 53) % 60);
		const len = 22 + ((k * 31) % 30);
		return stroke([[x, y], [x + len / 2, y - 1.5], [x + len, y]], { w: 1.1, seed: 4100 + k, over: 0.4 });
	}).join('');
	const reeds = Array.from({ length: 6 }, (_, k) => {
		const x = 374 + k * 12;
		const top = 296 + ((k * 17) % 26);
		const bend = (k % 2 ? 1 : -1) * 6;
		return stroke(curve([[x, 396], [x + bend * 0.4, 350], [x + bend, top]], 4), { w: 1.4, heavy: 0.6, seed: 4120 + k, over: 0.6 }) + (k % 2 ? '' : outline(ellipse(x + bend, top + 2, 4, 12, 14), { w: 1.1, seed: 4130 + k }));
	}).join('');
	const heads = [0, 2, 4].map((k) => shape(ellipse(374 + k * 12 + (k % 2 ? 6 : -6), 298 + ((k * 17) % 26) + 2, 4, 12, 14))).join('');
	const shoreTrees = [[30, 302, 70], [86, 300, 92], [150, 302, 64], [252, 304, 78], [320, 304, 56]].map(([x, b, t], k) => pine(x ?? 0, b ?? 0, t ?? 0, 4200 + k * 20));
	const hill: P[] = curve([[740, 548], [790, 390], [850, 240], [910, 150], [1010, 176], [1110, 214], [1200, 232]], 8);
	const hillFill: P[] = [...hill, [1200, GROUND], [740, GROUND]];
	const hillTrees = [[838, 268, 84], [1050, 200, 96], [1150, 226, 70]].map(([x, b, t], k) => pine(x ?? 0, b ?? 0, t ?? 0, 4400 + k * 20));
	const hillShade: P[] = [[920, 156], [1010, 178], [1110, 216], [1200, 234], [1200, 420], [1000, 360]];
	const ground: P[] = curve([[0, GROUND + 2], [300, GROUND - 3], [600, GROUND + 4], [900, GROUND - 2], [1200, GROUND + 1]], 8);
	const grass = Array.from({ length: 22 }, (_, k) => {
		const x = 20 + k * 55 + ((k * 23) % 19);
		const y = GROUND + 6 + ((k * 7) % 18);
		return stroke([[x, y], [x - 3, y - 12]], { w: 1, seed: 4500 + k, over: 0.3 }) + stroke([[x + 5, y], [x + 7, y - 9]], { w: 0.9, seed: 4530 + k, over: 0.3 });
	}).join('');
	const near: P[] = [[0, GROUND + 30], [W, GROUND + 30], [W, H], [0, H]];
	const cloud: P[] = curve([[520, 150], [530, 112], [572, 104], [600, 78], [650, 84], [672, 112], [712, 116], [722, 150], [520, 150]], 6);
	const birds = [[380, 200, 1], [420, 176, 0.8], [800, 196, 0.9]].map(([x = 0, y = 0, k = 1], i) => stroke(curve([[x - 16 * k, y - 4 * k], [x - 7 * k, y - 9 * k], [x, y], [x + 7 * k, y - 9 * k], [x + 16 * k, y - 4 * k]], 3), { w: 1.3, seed: 4600 + i, over: 0.3 })).join('');
	return {
		paper: shape(box(0, 0, W, H)),
		pencil: shape([[0, 300], [W, 300]], false),
		water: shape(lake),
		waterTone: hatch(lake, 0.02, 5, 4140, { cluster: 4, skip: 0.3, trim: 0.45 }),
		hill: shape(hillFill),
		fill: shoreTrees.map((t) => t.fill).join('') + hillTrees.map((t) => t.fill).join('') + shape(cloud),
		ink:
			line(shore, { w: 1.4, heavy: 0.8, seed: 4101 }) +
			line([[0, 396], [200, 390], [420, 398], [600, 392]], { w: 1.2, seed: 4102 }) +
			ripples +
			reeds +
			line(hill, { w: 1.8, heavy: 1, seed: 4401 }) +
			line(ground, { w: 1.8, heavy: 1.2, seed: 4501 }) +
			grass +
			birds +
			line(cloud, { w: 1.5, heavy: 0.8, seed: 4610 }) +
			shoreTrees.map((t) => t.ink).join('') +
			hillTrees.map((t) => t.ink).join(''),
		dark: heads,
		tone: shoreTrees.map((t) => t.tone).join('') + hillTrees.map((t) => t.tone).join('') + hatch(hillShade, 1.0, 4.4, 4460, { cluster: 5, skip: 0.35, trim: 0.5 }),
		cloudTone: hatch([[530, 136], [722, 136], [716, 150], [524, 150]], 0.1, 3, 4620, { cluster: 4, skip: 0.2 }),
		near: hatch(near, 2.75, 9, 4560, { cluster: 4, skip: 0.5, trim: 0.55 }),
	};
}

/** Signal arcs on both sides of an antenna tip; `k` picks the ring, so CSS can fade them in one after another. */
function waves(tip: P, seed: number) {
	return [26, 46, 66].map((r, k) => {
		const right = arc(tip[0], tip[1], r, r, -0.75, 0.55, 8);
		const left = arc(tip[0], tip[1], r, r, Math.PI - 0.55, Math.PI + 0.75, 8);
		return { k, d: line(right, { w: 1.6, seed: seed + k * 2, over: 0.4 }) + line(left, { w: 1.6, seed: seed + k * 2 + 1, over: 0.4 }) };
	});
}

function campArt(id: Channel, cx: number, seed: number) {
	const out = id === 'lake' ? -1 : 1;
	const body = box(cx - 130, 250, cx + 130, 528, 26);
	const ax = cx + out * 80;
	const antenna = box(ax - 14, 150, ax + 14, 252, 12);
	const tip: P = [ax, 142];
	const led: P = [cx - out * 92, 278];
	const grille = box(cx - 100, 300, cx + 100, 380, 12);
	const slots = [0, 1, 2, 3, 4, 5].map((k) => stroke([[cx - 86, 312 + k * 12], [cx + 86, 312.5 + k * 12]], { w: 2.4, seed: seed + 20 + k, over: 0.2 })).join('');
	const tape = box(cx - 100, 392, cx + 100, 436, 4);
	const dial = box(cx - 100, 448, cx + 100, 490, 7);
	const log = box(cx - 176, 526, cx + 170, 590, 8);
	const end = ellipse(cx + 170, 558, 16, 32, 26);
	const rings = [0.62, 0.3].map((f, k) => line(loop(ellipse(cx + 170, 558, 16 * f, 32 * f, 18)), { w: 0.9, seed: seed + 40 + k })).join('');
	const bark = [0, 1, 2, 3].map((k) => stroke([[cx - 160 + k * 20, 540 + k * 11], [cx + 40 + k * 26, 542 + k * 11]], { w: 1, seed: seed + 50 + k, over: 0.4 })).join('');
	const side: P[] = out < 0 ? [[cx + 104, 262], [cx + 128, 274], [cx + 128, 520], [cx + 104, 526]] : [[cx - 128, 274], [cx - 104, 262], [cx - 104, 526], [cx - 128, 520]];
	const bubble = id === 'lake' ? [cx - 40, 14, cx + 240, 112] : [cx - 240, 14, cx + 40, 112];
	const [bx0 = 0, by0 = 0, bx1 = 0, by1 = 0] = bubble;
	const bubbleBox = box(bx0, by0, bx1, by1, 30);
	const tailX = id === 'lake' ? bx0 + 70 : bx1 - 70;
	const tail: P[] = [[tailX - 22, by1 - 2], [tailX + out * 34, 196], [tailX + 22, by1 - 2]];
	return {
		id,
		fill: shape(body) + shape(antenna) + shape(log) + shape(end),
		tape: shape(tape),
		window: shape(dial),
		ink:
			outline(body, { w: 2.2, heavy: 1.8, seed: seed + 1, centre: [cx, 390] }) +
			outline(antenna, { w: 1.6, heavy: 1, seed: seed + 2 }) +
			[0, 1, 2, 3].map((k) => stroke([[ax - 12, 172 + k * 18], [ax + 12, 173 + k * 18]], { w: 1, seed: seed + 3 + k, over: 0.2 })).join('') +
			outline(ellipse(led[0], led[1], 11, 11, 18), { w: 1.3, seed: seed + 8 }) +
			outline(grille, { w: 1.4, heavy: 0.8, seed: seed + 9 }) +
			slots +
			outline(tape, { w: 1.2, seed: seed + 10 }) +
			outline(dial, { w: 2, heavy: 1.2, seed: seed + 11 }) +
			outline(log, { w: 2, heavy: 1.6, seed: seed + 12, centre: [cx, 556] }) +
			outline(end, { w: 1.5, heavy: 1, seed: seed + 13 }) +
			rings +
			bark,
		tone: hatch(side, 1.45, 3.2, seed + 30, { cluster: 4, skip: 0.15, trim: 0.25 }) + hatch(box(cx - 170, 566, cx + 160, 588), 0.25, 3, seed + 31, { cluster: 4, skip: 0.3 }),
		shadow: hatch(ellipse(cx + 10, 596, 200, 14, 30), 0.12, 2.6, seed + 32, { cluster: 4, skip: 0.2 }),
		glow: wash(ellipse(led[0], led[1], 22, 22, 24), seed + 60, 4, 3),
		lit: wash(box(cx - 96, 452, cx + 96, 486, 6), seed + 61, 2, 2),
		waves: waves(tip, seed + 70),
		bubble: shape(bubbleBox) + shape(tail),
		bubbleInk: outline(bubbleBox, { w: 1.8, heavy: 1, seed: seed + 80 }) + stroke([tail[0] ?? tip, tail[1] ?? tip], { w: 1.6, seed: seed + 81, over: 0.3 }) + stroke([tail[1] ?? tip, tail[2] ?? tip], { w: 1.6, seed: seed + 82, over: 0.3 }),
		tapeAt: place(cx - 100, 392, cx + 100, 436),
		dialAt: place(cx - 100, 448, cx + 100, 490),
		fileAt: place(cx - 110, 494, cx + 110, 524),
		bubbleAt: place(bx0, by0, bx1, by1),
	};
}

function hikerArt() {
	const body = box(462, 470, 738, 880, 32);
	const antenna = box(TIP[0] - 14, 338, TIP[0] + 14, 472, 12);
	const knob = box(510, 428, 570, 472, 6);
	const knurl = [0, 1, 2, 3, 4, 5].map((k) => stroke([[516 + k * 9.6, 434], [516 + k * 9.6, 468]], { w: 1, seed: 5040 + k, over: 0.2 })).join('');
	const screen = box(482, 494, 718, 590, 12);
	const thumb: P[] = curve([[452, 860], [434, 780], [452, 730], [494, 718], [512, 744], [490, 790], [494, 860]], 5);
	const fingers = [0, 1, 2, 3].map((k) => ellipse(746, 646 + k * 46, 30, 24, 22));
	const side: P[] = [[710, 480], [736, 494], [736, 820], [710, 820]];
	const ring = ellipse(HIKER, 690, 72, 72, 40);
	const cap = ellipse(HIKER, 686, 60, 60, 36);
	return {
		fill: shape(body) + shape(antenna) + shape(knob) + shape(ellipse(540, 428, 30, 7, 20)),
		screen: shape(screen),
		hand: fingers.map((f) => shape(f)).join('') + shape(thumb),
		ink:
			outline(body, { w: 2.4, heavy: 2, seed: 5001, centre: [HIKER, 640] }) +
			outline(antenna, { w: 1.6, heavy: 1, seed: 5002 }) +
			[0, 1, 2, 3, 4].map((k) => stroke([[TIP[0] - 12, 362 + k * 20], [TIP[0] + 12, 363 + k * 20]], { w: 1, seed: 5003 + k, over: 0.2 })).join('') +
			outline(knob, { w: 1.6, heavy: 1, seed: 5010 }) +
			outline(ellipse(540, 428, 30, 7, 20), { w: 1.1, seed: 5011 }) +
			knurl +
			outline(screen, { w: 2, heavy: 1.2, seed: 5012 }) +
			outline(ring, { w: 1.8, heavy: 1.4, seed: 5013, centre: [HIKER, 690] }),
		handInk: fingers.map((f, k) => outline(f, { w: 1.5, heavy: 1, seed: 5020 + k })).join('') + outline(thumb, { w: 1.6, heavy: 1.2, seed: 5030 }) + stroke([[482, 740], [476, 752]], { w: 1, seed: 5031, over: 0.2 }),
		tone: hatch(side, 1.45, 3, 5050, { cluster: 4, skip: 0.15, trim: 0.25 }) + hatch(box(468, 760, 708, 820), 0.3, 3.6, 5051, { cluster: 4, skip: 0.4, trim: 0.4 }),
		glow: wash(box(488, 500, 712, 584, 10), 5060, 2, 3),
		waves: waves(TIP, 5070),
		talk: { cap: shape(cap), ink: outline(cap, { w: 1.6, heavy: 1.2, seed: 5080, centre: [HIKER, 686] }), view: view(520, 610, 680, 770) },
		fin: { d: shape(box(532, 378, 548, 430, 6)), ink: outline(box(532, 378, 548, 430, 6), { w: 1.4, seed: 5090 }), view: view(420, 330, 660, 480) },
		screenAt: place(482, 494, 718, 590),
		talkAt: place(520, 610, 680, 770),
		knobAt: place(420, 330, 660, 480),
	};
}

/** The whole figure, frozen into walkie.art.ts. */
export function drawing() {
	const xs: Record<Channel, number> = { lake: 230, hill: 970 };
	return {
		box: view(0, 0, W, H),
		scenery: sceneryArt(),
		camps: CAMPS.map((camp, k) => ({ ...camp, ...campArt(camp.id, xs[camp.id], 6000 + k * 200) })),
		hiker: hikerArt(),
	};
}

/** The text of walkie.art.ts, as the test freezes it. */
export const frozen = (art: ReturnType<typeof drawing>) => `// Written by walkie.test.ts from walkie.ts. Run the figure tests with -u to refresh.
import type { drawing } from './walkie.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
