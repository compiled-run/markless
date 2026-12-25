// A paper ID card with a name line and an age line, a paper form with a rubber stamp, and pink button tabs: flat ink drawings frozen into object.art.ts.
import { ellipse, jitter, roundRect } from '../ink/desk.ts';
import { hatch, line, outline, type P, pathOf, pool, r1, resample, seeded, wash } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { button } from '../ink/screen.ts';

/** The card, in its own units; every card figure draws this same card. */
export const CARD = { w: 400, h: 232 } as const;
/** Where each line of the card is written: the label, the small crossed-out value, and the live value, on one baseline. */
export const ROWS = { label: 150, old: 200, now: 262, name: 104, age: 176 } as const;
export const SIZES = { label: 13, old: 15, now: 34 } as const;

/** The stamped form and where the stamp rests, presses, and the trail of ages sits. */
export const FORM = { x: 20, y: 18, w: 400, h: 264 } as const;
export const LINES = { name: 104, age: 226, label: 54, value: 140 } as const;
/** Slots on the age line: the one hidden under the label box, two struck-out slots, and the newest stamped value. */
export const SLOTS = { gone: 84, first: 132, second: 172, newest: 214 } as const;
export const TRAIL_SIZES = { old: 17, now: 34 } as const;

const rect = (x0: number, y0: number, x1: number, y1: number, r: number, seed: number, amount = 0.8, step = 5) => jitter(resample(roundRect(x0, y0, x1, y1, r), step, true), seed, amount);

/** A wobbly pen stroke left to right, stroked rather than filled so it can be drawn on. */
function strike(x0: number, x1: number, y: number, seed: number) {
	const rnd = seeded(seed);
	const pts: P[] = Array.from({ length: 7 }, (_, i) => [x0 + ((x1 - x0) * i) / 6, y - i * 0.25 + (rnd() - 0.5) * 1.2]);
	const d = pathOf(pts.map(([x, py]) => [r1(x), r1(py)] as P));
	return { d, length: Math.ceil(Math.hypot(x1 - x0, 2) + 4) };
}

/** A yellow wash behind a live value, its darker pool and a soft edge. */
function washOver(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const zone = rect(x0, y0, x1, y1, 7, seed, 2.4, 4);
	return { wash: wash(zone, seed + 1, 1.2, 3), pool: wash(pool(zone, [x1, y1], 0.55), seed + 2, 0.6, 2), edge: outline(zone, { w: 0.5, seed: seed + 3, over: 1 }) };
}

function shadowUnder(x0: number, y0: number, x1: number, y1: number, r: number, seed: number) {
	const shadow = rect(x0 + 8, y0 + 10, x1 + 8, y1 + 10, r, seed, 1.1, 8);
	return { shadow: pathOf(shadow, true), shadowHatch: hatch(shadow, -0.45, 2.6, seed + 1, { cluster: 4, skip: 0.3, trim: 0.5 }) };
}

function cardArt() {
	const { w, h } = CARD;
	const body = rect(0, 0, w, h, 14, 7101, 1, 6);
	const band: P[] = rect(0, 0, w, 40, 14, 7102, 0.6, 6).map(([x, y]) => [x, Math.min(y, 34)] as P);
	const photo = rect(22, 52, 132, 204, 5, 7103);
	const head = jitter(ellipse(77, 104, 23, 27, 30), 7104, 1);
	const shoulders: P[] = [[32, 203], [38, 170], [56, 152], [77, 147], [98, 152], [116, 170], [122, 203]];
	const hair: P[] = [[54, 98], [56, 84], [68, 76], [84, 76], [96, 84], [100, 98], [92, 90], [74, 86], [62, 92]];
	const rule = (y: number, seed: number) => line([[150, y + 12], [382, y + 13]], { w: 0.8, seed, over: 1 });
	return {
		...shadowUnder(0, 0, w, h, 14, 7110),
		body: pathOf(body, true),
		ink: outline(body, { w: 2, heavy: 1.6, centre: [w / 2, h / 2], seed: 7111 }) + line([[6, 34], [w - 6, 34.5]], { w: 1, seed: 7112 }),
		band: hatch(band, 0.15, 2.8, 7113, { cluster: 6, skip: 0.25 }),
		photo: pathOf(photo, true),
		photoHatch: hatch(photo, 0.7, 4.2, 7114, { cluster: 3, skip: 0.35, trim: 0.4 }),
		photoInk: outline(photo, { w: 1.1, seed: 7115 }) + outline(head, { w: 1.3, seed: 7116 }) + line(shoulders, { w: 1.3, heavy: 0.8, seed: 7117 }) + hatch(hair, 0.5, 1.8, 7118, { cluster: 5 }),
		face: pathOf(head, true),
		rules: rule(ROWS.name, 7120) + rule(ROWS.age, 7121),
		pencil: pencil([[-14, -4], [w + 22, -2]], 7130) + pencil([[w + 4, -16], [w + 2, h + 18]], 7131) + pencil([[140, ROWS.name + 12], [w + 14, ROWS.name + 13]], 7132),
		washes: { name: washOver(254, ROWS.name - 34, 380, ROWS.name + 8, 7140), age: washOver(254, ROWS.age - 34, 318, ROWS.age + 8, 7150) },
		strikes: { name: strike(-3, 46, -6, 7160), age: strike(-3, 22, -6, 7161) },
	};
}

function formArt() {
	const { x, y, w, h } = FORM;
	const sheet = rect(x, y, x + w, y + h, 3, 7201, 1, 6);
	const band: P[] = [[x + 2, y + 2], [x + w - 2, y + 2], [x + w - 2, y + 30], [x + 2, y + 30]];
	const box = (base: number, seed: number) => rect(x + 18, base - 32, x + 94, base + 10, 3, seed, 0.6, 4);
	const nameBox = box(LINES.name, 7210);
	const ageBox = box(LINES.age, 7211);
	const dotted = (base: number, seed: number) =>
		Array.from({ length: 24 }, (_, i) => line([[x + 104 + i * 12, base + 12 + Math.sin(i + seed) * 0.4], [x + 111 + i * 12, base + 12.4]], { w: 0.7, seed: seed + i, over: 0 })).join('');
	return {
		...shadowUnder(x, y, x + w, y + h, 3, 7220),
		sheet: pathOf(sheet, true),
		ink: outline(sheet, { w: 2, heavy: 1.6, centre: [x + w / 2, y + h / 2], seed: 7221 }) + line([[x + 4, y + 31], [x + w - 4, y + 30]], { w: 0.9, seed: 7222 }),
		band: hatch(band, 0.12, 3, 7223, { cluster: 6, skip: 0.3 }),
		boxes: { name: pathOf(nameBox, true), age: pathOf(ageBox, true) },
		boxInk: { name: outline(nameBox, { w: 1.1, seed: 7224 }), age: outline(ageBox, { w: 1.1, seed: 7225 }) },
		rules: dotted(LINES.name, 7230) + dotted(LINES.age, 7260),
		pencil: pencil([[x - 12, y - 4], [x + w + 30, y - 2]], 7290) + pencil([[x + 106, y + 40], [x + 104, y + h + 12]], 7291) + pencil([[x + 96, LINES.age + 12], [x + w + 120, LINES.age + 13]], 7292),
		wash: washOver(SLOTS.newest - 8, LINES.age - 36, SLOTS.newest + 50, LINES.age + 8, 7300),
		imprint: outline(rect(SLOTS.newest - 10, LINES.age - 38, SLOTS.newest + 52, LINES.age + 10, 2, 7310, 1.2, 4), { w: 1.4, seed: 7311 }),
		strike: strike(-3, 22, -6, 7320),
	};
}

/** The stamp, side on, with the middle of its rubber at (0, 0): rubber, mount, neck and knob. */
function stampArt() {
	const rubber = rect(-34, -8, 34, 0, 1.5, 7401, 0.4, 3);
	const mount = rect(-38, -30, 38, -8, 3, 7402, 0.6, 4);
	const neck = rect(-8, -46, 8, -29, 2, 7403, 0.4, 3);
	const knob = jitter(ellipse(0, -58, 18, 14, 28), 7404, 0.6);
	const rim: P[] = [[-38, -24], [38, -24.5]];
	return {
		wood: [mount, neck, knob].map((p) => pathOf(p, true)).join(''),
		rubber: pathOf(rubber, true),
		ink:
			outline(rubber, { w: 1.2, heavy: 1, seed: 7405 }) +
			outline(mount, { w: 1.6, heavy: 1.4, centre: [0, -19], seed: 7406 }) +
			outline(neck, { w: 1.2, seed: 7407 }) +
			outline(knob, { w: 1.5, heavy: 1.2, centre: [0, -58], seed: 7408 }) +
			line(rim, { w: 0.7, seed: 7409 }),
		shade: hatch(rect(8, -29, 37, -9, 1, 7410, 0.3), 1.1, 2.4, 7411, { cluster: 4 }) + hatch(jitter(ellipse(6, -54, 11, 9, 20), 7412, 0.4), 0.8, 2.2, 7413, { cluster: 3 }),
		rubberHatch: hatch(rubber, 0.2, 1.6, 7414, { cluster: 6 }),
		contact: hatch(jitter(ellipse(4, 3, 44, 5, 24), 7415, 0.5), -0.2, 2.2, 7416, { cluster: 5, skip: 0.2 }),
	};
}

/** The alias card: wider than CARD so Jorge de Guzman (316 units at 34 px) fits, with each label above its value and the crossed-out value beside the label. */
export const ALIAS_CARD = { w: 500, h: 232 } as const;
export const ALIAS_ROWS = { x: 150, old: 200, ageOld: 186, nameLabel: 68, name: 106, ageLabel: 148, age: 186 } as const;

const mirror = (pts: P[]): P[] => pts.map(([px, py]) => [154 - px, py] as P);
const turn = (pts: P[], [cx, cy]: P, a: number): P[] => pts.map(([px, py]) => [cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a)] as P);

/** Joke-shop glasses: round frames, bushy brows, a big nose and a moustache far too wide, hung crooked off the nose. */
function glasses() {
	const frame = (cx: number, seed: number) => outline(jitter(ellipse(cx, 100, 9, 8.5, 24), seed, 0.3), { w: 2.8, heavy: 1.4, seed: seed + 1 });
	const brow: P[] = [[57, 89], [60, 84.5], [67, 83], [74, 84.5], [76, 88], [69, 87], [62, 87.5]];
	const half: P[] = [[77, 116], [70, 114.5], [62, 115], [53, 117.5], [46, 121.5], [44, 126], [49, 124.5], [53, 127], [57, 124.8], [61, 127.5], [65, 125.2], [69, 127.6], [73, 125.4], [77, 127]];
	const tache = turn([...half, ...mirror(half).reverse()], [77, 118], -0.06);
	const nose = jitter(ellipse(77, 111, 7.5, 8, 22), 7720, 0.3);
	return {
		skin: pathOf(nose, true),
		dark: pathOf(jitter(brow, 7721, 0.3), true) + pathOf(jitter(mirror(brow), 7722, 0.3), true) + pathOf(jitter(tache, 7723, 0.4), true),
		fur: '',
		ink:
			frame(67, 7724) +
			frame(87, 7726) +
			line([[75.5, 98.5], [77, 96.5], [78.5, 98.5]], { w: 2, seed: 7728 }) +
			line([[58, 99], [53, 101]], { w: 1.6, seed: 7729 }) +
			line([[96, 99], [101, 101]], { w: 1.6, seed: 7730 }) +
			outline(nose, { w: 1.2, seed: 7731 }) +
			outline(jitter(tache, 7723, 0.4), { w: 1, seed: 7732 }),
		hatch: hatch(jitter(ellipse(80.5, 113, 3.5, 4.5, 14), 7733, 0.2), 0.9, 1.6, 7734, { cluster: 3 }),
	};
}

/** A fake beard, too big and the wrong colour, held on by elastic over the ears: the runner-up disguise, not drawn. */
export function beard() {
	const half: P[] = [[77, 113], [70, 114], [63, 112], [57, 107], [52, 109], [53, 120], [56, 131], [62, 140], [69, 146], [77, 149]];
	const fluff = jitter(resample([...half, ...mirror(half).reverse()], 3, true), 7740, 1.6);
	const hole = jitter(ellipse(77, 124, 6, 3, 16), 7741, 0.3);
	const elastic: P[] = [[54, 110], [50.5, 100], [52, 89], [57, 81]];
	return {
		skin: pathOf(hole, true),
		dark: '',
		fur: pathOf(fluff, true),
		ink:
			outline(fluff, { w: 1.3, heavy: 1, seed: 7742 }) +
			outline(hole, { w: 0.9, seed: 7743 }) +
			line([[72.5, 124.5], [77, 125.5], [81.5, 123]], { w: 1, seed: 7744 }) +
			line(elastic, { w: 0.8, seed: 7745 }) +
			line(mirror(elastic), { w: 0.8, seed: 7746 }),
		hatch: hatch(fluff, 1.2, 2.2, 7747, { cluster: 4, skip: 0.15 }) + hatch(fluff, -0.9, 3.2, 7748, { cluster: 3, skip: 0.4 }),
	};
}

/** A cartoon face in colour on a tinted photo: never a likeness of anyone. */
function portraitArt() {
	const photo = rect(22, 52, 132, 204, 5, 7103);
	const head = jitter(ellipse(77, 105, 22, 28, 32), 7701, 0.8);
	const ear = (cx: number, seed: number) => jitter(ellipse(cx, 107, 4.5, 7, 14), seed, 0.3);
	const ears = [ear(54.5, 7702), ear(99.5, 7703)];
	const neck = rect(68, 124, 86, 152, 3, 7704, 0.4, 4);
	const shirt: P[] = [[24, 204], [28, 176], [40, 160], [60, 151], [68, 148], [77, 160], [86, 148], [94, 151], [114, 160], [126, 176], [130, 204]];
	const hair: P[] = [[55, 100], [53, 88], [58, 78], [68, 71], [80, 69], [92, 72], [100, 80], [102, 92], [99, 100], [96, 88], [88, 82], [76, 81], [64, 84], [58, 92]];
	const shirtShape = jitter(shirt, 7705, 0.6);
	const hairShape = jitter(hair, 7706, 0.4);
	const eye = (cx: number, seed: number) => pathOf(jitter(ellipse(cx, 99.5, 1.7, 1.9, 10), seed, 0.1), true);
	return {
		photo: pathOf(photo, true),
		frame: outline(photo, { w: 1.1, seed: 7115 }),
		backdrop: hatch(photo, 0.7, 4.2, 7114, { cluster: 3, skip: 0.35, trim: 0.4 }),
		shirt: pathOf(shirtShape, true),
		skin: [neck, ...ears, head].map((part) => pathOf(part, true)).join(''),
		hair: pathOf(hairShape, true),
		ink:
			line(shirtShape, { w: 1.3, heavy: 0.8, seed: 7707 }) +
			line([[68, 148], [72, 165], [77, 160], [82, 165], [86, 148]], { w: 1.1, seed: 7708 }) +
			outline(neck, { w: 0.9, seed: 7709 }) +
			ears.map((part, i) => outline(part, { w: 1, seed: 7710 + i })).join('') +
			outline(head, { w: 1.3, heavy: 1, centre: [77, 105], seed: 7712 }) +
			outline(hairShape, { w: 1.1, seed: 7713 }) +
			line([[63, 92.5], [71, 91]], { w: 1.4, seed: 7714 }) +
			line([[83, 91], [91, 92.5]], { w: 1.4, seed: 7715 }) +
			eye(68, 7716) +
			eye(86, 7717) +
			line([[77, 98], [74.5, 110], [78.5, 111]], { w: 0.9, seed: 7718 }) +
			line([[70.5, 120], [77, 121.5], [84.5, 117.5]], { w: 1.2, seed: 7719 }),
		hatch:
			hatch(hairShape, 0.5, 1.8, 7118, { cluster: 5 }) +
			hatch(rect(100, 160, 126, 202, 2, 7750, 0.5), 1.1, 3, 7751, { cluster: 4, skip: 0.3 }) +
			hatch(jitter(ellipse(92, 116, 5, 9, 16), 7752, 0.3), 1, 2.4, 7753, { cluster: 3, skip: 0.3 }),
		disguise: glasses(),
	};
}

function aliasCardArt() {
	const { w, h } = ALIAS_CARD;
	const { x, name, age } = ALIAS_ROWS;
	const body = rect(0, 0, w, h, 14, 7601, 1, 6);
	const band: P[] = rect(0, 0, w, 40, 14, 7602, 0.6, 6).map(([bx, by]) => [bx, Math.min(by, 34)] as P);
	const rule = (y: number, seed: number) => line([[x, y + 12], [w - 18, y + 13]], { w: 0.8, seed, over: 1 });
	return {
		...shadowUnder(0, 0, w, h, 14, 7610),
		body: pathOf(body, true),
		ink: outline(body, { w: 2, heavy: 1.6, centre: [w / 2, h / 2], seed: 7611 }) + line([[6, 34], [w - 6, 34.5]], { w: 1, seed: 7612 }),
		band: hatch(band, 0.15, 2.8, 7613, { cluster: 6, skip: 0.25 }),
		portrait: portraitArt(),
		rules: rule(name, 7620) + rule(age, 7621),
		pencil: pencil([[-14, -4], [w + 22, -2]], 7630) + pencil([[w + 4, -16], [w + 2, h + 18]], 7631) + pencil([[x - 10, name + 12], [w + 14, name + 13]], 7632),
		washes: { long: washOver(x - 8, name - 32, x + 316 + 12, name + 8, 7640), short: washOver(x - 8, name - 32, x + 75 + 14, name + 8, 7645), age: washOver(x - 8, age - 32, x + 52, age + 8, 7650) },
		strikes: { long: strike(-3, 140, -6, 7660), short: strike(-3, 36, -6, 7662), age: strike(-3, 22, -6, 7661) },
	};
}

/** The whole set of drawings, frozen into object.art.ts. */
export function drawing() {
	return {
		card: cardArt(),
		alias: aliasCardArt(),
		form: formArt(),
		stamp: stampArt(),
		button: button(150, 50, 7501),
		layout: { ROWS, SIZES, SLOTS, LINES, TRAIL_SIZES, ALIAS_ROWS, ALIAS_CARD },
	};
}
