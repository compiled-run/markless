// A rooftop alley at night for Diagnostics "a key fixes this list": two roofs across an alley, a kid with a glowing wind-up device on her chest, and the chalk outlines she leaves where she stood.
// Run from website/: node --experimental-strip-types scripts/example-art/diagnostics-key-alley.ts
import { arc, dab, dot, draw, loop, shade, sheet, write, YELLOW } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { line, seeded } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent, RED } from './computed-chain-kit.ts';

const SKIN = '#c98d63';
const HAIR = '#3b2b26';
const HOODIE = '#f0b84f';
const SHORTS = '#4a4152';
const WHITE = '#fbf8f1';
const BRASS = '#e6c36a';
const FACE = '#9ad8ff';
const BRIGHT = '#effaff';
const DIM = '#c9c4bb';
const HALO = '#bfe5fb';
const WOOD = '#d2a679';
const STONE = '#b8c4d6';

const fill = (s: Sheet, pts: P[], color: string, w = 1) => {
	dab(s, pts, color);
	loop(s, pts, w);
};

// The outer circle with the inner one bitten out of it.
function crescent(cx: number, cy: number, r: number, bx: number, by: number, br: number): P[] {
	const ring = (x: number, y: number, rr: number) => Array.from({ length: 96 }, (_, i) => [x + Math.cos((i / 96) * Math.PI * 2) * rr, y + Math.sin((i / 96) * Math.PI * 2) * rr] as P);
	const outside = ring(cx, cy, r).map((p) => Math.hypot(p[0] - bx, p[1] - by) > br);
	const start = outside.findIndex((on, i) => on && !outside[(i + 95) % 96]);
	const outer: P[] = [];
	const rim = ring(cx, cy, r);
	for (let k = 0; k < 96; k++) {
		const i = (start + k) % 96;
		if (!outside[i]) break;
		outer.push(rim[i] ?? [0, 0]);
	}
	const bite = ring(bx, by, br).filter((p) => Math.hypot(p[0] - cx, p[1] - cy) < r);
	const end = outer.at(-1) ?? [0, 0];
	bite.sort((a, b) => Math.hypot(a[0] - end[0], a[1] - end[1]) - Math.hypot(b[0] - end[0], b[1] - end[1]));
	const inner: P[] = [];
	let here = end;
	const left = [...bite];
	while (left.length) {
		left.sort((a, b) => Math.hypot(a[0] - here[0], a[1] - here[1]) - Math.hypot(b[0] - here[0], b[1] - here[1]));
		here = left.shift() ?? here;
		inner.push(here);
	}
	return [...outer, ...inner];
}

// The near roofline a far building hides behind: the left roof, the alley's mouth, the right roof.
const roofline = (x: number) => (x <= 84 ? 170 : x < 116 ? 174 : 156);

function farBlock(x0: number, x1: number, top: number): P[] {
	const pts: P[] = [[x0, top], [x1, top]];
	for (const edge of [116, 84]) {
		if (x1 > edge && x0 < edge) pts.push([edge, roofline(edge + 0.1)], [edge, roofline(edge - 0.1)]);
	}
	pts.splice(2, 0, [x1, roofline(x1 - 0.1)]);
	pts.push([x0, roofline(x0 + 0.1)]);
	return pts;
}

// The scene, 200 x 360: the left roof's top at y 170, the right roof's at y 156, the alley between x 84 and 116.
function city(): string {
	const s = sheet(7101);
	const marks: string[] = [];
	const rnd = seeded(71);

	// The moon, a thin cloud, and stars.
	marks.push(onAccent(s, () => {
		fill(s, crescent(40, 38, 15, 48, 31, 12.5), YELLOW, 1.3);
		dot(s, 33, 46, 0.9);
		dot(s, 30, 38, 0.6);
	}));
	draw(s, [[18, 56], [32, 55], [40, 57], [60, 56]], 0.7);
	draw(s, [[26, 60], [46, 59.5]], 0.5);
	for (const [x, y, r] of [[96, 18, 2.2], [130, 34, 1.6], [176, 16, 2.4], [74, 62, 1.4], [190, 52, 1.5], [12, 84, 1.3], [146, 66, 1.2], [110, 46, 1]] as const) {
		draw(s, [[x - r, y], [x + r, y]], 0.6);
		draw(s, [[x, y - r], [x, y + r]], 0.6);
	}

	// The far skyline: thin outlines and light hatching, a few windows still lit.
	const far: P[][] = [
		farBlock(-2, 22, 116),
		farBlock(20, 42, 98),
		farBlock(42, 58, 124),
		farBlock(58, 74, 80),
		farBlock(74, 98, 108),
		farBlock(98, 120, 92),
		farBlock(120, 140, 120),
		farBlock(188, 202, 96),
	];
	for (const block of far) {
		loop(s, block, 0.55);
		shade(s, block, -0.9, 6.5);
	}
	draw(s, [[66, 80], [66, 68]], 0.6);
	draw(s, [[63, 72], [69, 72]], 0.5);
	draw(s, [[109, 92], [109, 85], [112, 85]], 0.5);
	marks.push(onAccent(s, () => {
		for (const [x, y] of [[26, 108], [34, 124], [62, 92], [68, 110], [82, 116], [104, 100], [112, 120], [128, 132], [192, 108]] as const) {
			dab(s, box(x, y, x + 3.2, y + 4), YELLOW);
			loop(s, box(x, y, x + 3.2, y + 4), 0.4);
		}
	}));

	// The two near buildings, each with a cornice on top.
	const left: P[] = [[-4, 170], [86, 170], [86, 177], [84, 177], [84, 362], [-4, 362]];
	const right: P[] = [[114, 156], [204, 156], [204, 362], [116, 362], [116, 163], [114, 163]];
	loop(s, left, 1.6);
	loop(s, right, 1.6);
	draw(s, [[-4, 177], [84, 177]], 1.1);
	draw(s, [[116, 163], [204, 163]], 1.1);
	draw(s, [[-4, 173.4], [86, 173.6]], 0.5);
	draw(s, [[114, 159.4], [204, 159.6]], 0.5);
	shade(s, box(-4, 177, 84, 183), -0.9, 2.2);
	shade(s, box(116, 163, 204, 169), -0.9, 2.2);

	// The alley between them, deep in shadow, with a drainpipe.
	const alley: P[] = [[84, 174], [116, 174], [116, 362], [84, 362]];
	shade(s, alley, -0.9, 1.5);
	shade(s, alley, 0.7, 2.4);
	draw(s, [[89, 174], [89.4, 362]], 1);
	draw(s, [[92, 174], [92.4, 362]], 1);
	for (const y of [206, 262, 318]) draw(s, [[87.6, y], [93.6, y]], 1);

	// Windows: some lit, the rest dark glass.
	const window = (x: number, y: number, w: number, h: number) => {
		const pane = box(x, y, x + w, y + h);
		if (rnd() < 0.34) {
			marks.push(onAccent(s, () => {
				dab(s, pane, YELLOW);
				loop(s, pane, 1);
				draw(s, [[x + w / 2, y], [x + w / 2, y + h]], 0.7);
				draw(s, [[x, y + h * 0.45], [x + w, y + h * 0.45]], 0.7);
			}));
		} else {
			loop(s, pane, 1);
			shade(s, pane, -0.9, 1.7);
			draw(s, [[x + w / 2, y], [x + w / 2, y + h]], 0.6);
		}
		draw(s, [[x - 1.5, y + h + 1.5], [x + w + 1.5, y + h + 1.5]], 1.1);
	};
	for (const y of [196, 240, 284, 328]) for (const x of [8, 34, 60]) window(x, y, 15, 22);
	for (const y of [182, 226, 270, 314]) for (const x of [160, 184]) window(x, y, 13, 22);

	// Brick lines on the left face, sparse.
	for (let k = 0; k < 40; k++) {
		const x = 2 + rnd() * 76;
		const y = 186 + rnd() * 170;
		draw(s, [[x, y], [x + 5, y + 0.2]], 0.45);
	}

	// A fire escape on the right building, by the alley: three landings and the ladders between.
	for (const y of [204, 248, 292]) {
		draw(s, [[118, y], [152, y]], 1.4);
		draw(s, [[118, y - 9], [152, y - 9]], 0.9);
		for (let x = 120; x <= 152; x += 4) draw(s, [[x, y - 9], [x, y]], 0.5);
		draw(s, [[152, y], [148, y + 6]], 0.8);
	}
	for (const [x0, y0, x1, y1] of [[124, 204, 146, 248], [146, 248, 124, 292], [124, 292, 140, 330]] as const) {
		draw(s, [[x0, y0], [x1, y1]], 1);
		draw(s, [[x0 + 3, y0], [x1 + 3, y1]], 1);
		for (let k = 1; k < 7; k++) {
			const t = k / 7;
			draw(s, [[x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], [x0 + (x1 - x0) * t + 3, y0 + (y1 - y0) * t]], 0.5);
		}
	}

	// The left roof: a TV aerial and a vent cap.
	draw(s, [[18, 170], [18.4, 126]], 1.2);
	for (const [y, w] of [[132, 8], [139, 6], [146, 4]] as const) draw(s, [[18 - w, y], [18 + w, y + 0.4]], 0.8);
	draw(s, [[12, 170], [18, 150]], 0.5);
	marks.push(onAccent(s, () => {
		fill(s, box(60, 161, 66, 170), STONE, 1);
		fill(s, [[57.5, 158], [68.5, 158], [67.5, 161.5], [58.5, 161.5]], STONE, 1);
	}));

	// The right roof: a wooden water tank on legs.
	for (const x of [154, 182]) draw(s, [[x, 156], [x + (x < 170 ? 2 : -2), 132]], 1.3);
	draw(s, [[156, 152], [180, 136]], 0.6);
	draw(s, [[180, 152], [156, 136]], 0.6);
	draw(s, [[155, 143], [181, 143]], 0.6);
	marks.push(onAccent(s, () => {
		const tank: P[] = [[150, 106], [186, 106], [186.5, 132], [149.5, 132]];
		fill(s, tank, WOOD, 1.3);
		for (let x = 154; x < 186; x += 4) draw(s, [[x, 107], [x, 131]], 0.4);
		draw(s, [[150, 113], [186, 113]], 0.9);
		draw(s, [[150, 125], [186, 125]], 0.9);
		fill(s, [[147, 106.5], [168, 92], [189, 106.5]], WOOD, 1.3);
		draw(s, [[168, 92], [168, 88]], 0.8);
		dot(s, 168, 87.5, 1);
		shade(s, [[176, 107], [186, 107], [186.5, 132], [176, 132]], -0.9, 1.8);
	}));

	return finish(s, '0 0 200 360', [left, right, ...far], marks.join(''));
}

type Pose = 'ready' | 'wind' | 'dim';

// The kid, worked out in a 40 x 52 frame with her feet on y 50.5, facing right; drawn at twice that.
function body(pose: Pose) {
	const wind = pose === 'wind';
	return {
		hair: [[29.2, 8.4], [30.8, 5.2], [27.6, 4.8], [28, 1.4], [24.4, 3.2], [22.8, 0.4], [20.6, 3.6], [16.6, 2.2], [17.4, 5.6], [13.4, 6], [16.4, 8.6], [14, 11], [17.8, 11.2], [18.8, 14.2], [20.4, 10.6], [24, 8.6]] as P[],
		head: ellipse(24, 12, 6, 6.4, 28),
		scarf: [[19, 17.6], [27, 17], [27.6, 20.4], [19, 20.8]] as P[],
		tail: (wind
			? [[26, 18.6], [31, 14.6], [36.6, 15], [34.6, 11.6], [29.6, 11.8], [25.6, 16.4]]
			: [[19.4, 18.6], [13, 16.4], [7, 17.8], [2.4, 15.6], [4.6, 20], [10.6, 21.2], [19, 21.4]]) as P[],
		torso: [[17, 20.6], [26, 19.8], [29.2, 23.8], [27.8, 35], [17, 35.4], [15, 27]] as P[],
		shorts: [[17, 34.4], [28, 34.4], [29, 39], [23.4, 40], [22, 37.4], [19.4, 40], [15, 39]] as P[],
		front: [[24.4, 39], [28, 39], [31.2, 42.6], [30.4, 47.4], [28, 47.4], [28.4, 43.4], [24.4, 41]] as P[],
		back: [[16, 39], [19.6, 39.6], [16.6, 44.6], [13.4, 48.2], [11, 47.2], [13.6, 43.4]] as P[],
		shoeFront: [[27, 47.2], [31.4, 47.2], [34.6, 48.6], [34.6, 50.5], [26.6, 50.5]] as P[],
		shoeBack: [[9, 46.4], [13.6, 47.6], [13.2, 50.5], [7.4, 50.5], [7.6, 48]] as P[],
		armFront: [[26, 21], [29.6, 22], [32.4, 26.4], [30.4, 28], [27.4, 25]] as P[],
		handFront: [33.4, 24.6] as P,
		armBack: (wind
			? [[17, 22], [19.6, 24], [18.4, 27.4], [16.4, 27.8], [15.8, 24.4]]
			: [[17, 22], [19, 24.6], [13, 30], [11, 28.4]]) as P[],
		handBack: (wind ? [17.2, 27.4] : [11, 30.4]) as P,
	};
}

const twice = (pts: P[], ox: number): P[] => pts.map(([x, y]) => [x * 2 + ox, y * 2] as P);

function kid(s: Sheet, pose: Pose, ox: number): string {
	const b = body(pose);
	const T = (pts: P[]) => twice(pts, ox);
	const hand = (p: P) => T(ellipse(p[0], p[1], 1.8, 1.7, 12));
	return onAccent(s, () => {
		if (pose !== 'dim') dab(s, T(ellipse(23, 27, pose === 'wind' ? 9 : 7, pose === 'wind' ? 9 : 7, 24)), HALO);
		fill(s, T(b.tail), RED, 1.2);
		fill(s, T(b.back), SKIN, 1.2);
		fill(s, T(b.shoeBack), WHITE, 1.2);
		draw(s, T([[13.2, 46.2], [10.8, 45.6]]), 1);
		fill(s, T(b.armBack), HOODIE, 1.2);
		fill(s, T(b.shorts), SHORTS, 1.2);
		fill(s, T(b.front), SKIN, 1.2);
		draw(s, T([[28.2, 45.8], [30.6, 45.8]]), 1);
		fill(s, T(b.shoeFront), WHITE, 1.2);
		draw(s, T([[28.2, 49.2], [34, 49.4]]), 0.7);
		fill(s, T(b.torso), HOODIE, 1.4);
		draw(s, T([[17.4, 31.5], [28, 31.2]]), 0.7);
		fill(s, T(b.head), SKIN, 1.4);
		fill(s, T(b.hair), HAIR, 1.1);
		fill(s, T(b.scarf), RED, 1.2);
		draw(s, T(arc(21.4, 13, 1.4, 1.8, 100, 260, 6)), 0.9);

		// Goggles pushed up on her forehead.
		draw(s, T([[18.4, 9.2], [30.2, 7.2]]), 1.4);
		fill(s, T(ellipse(27, 7.6, 2.3, 2.1, 14)), YELLOW, 1);
		fill(s, T(ellipse(22.8, 8.4, 2, 1.9, 14)), YELLOW, 1);

		// Face: an eye, a brow, and a grin, or a frown when nothing is left to go back to.
		dot(s, ox + 27 * 2, 12.6 * 2, 1.4);
		draw(s, T([[25.8, 10.4], [28.4, 10]]), 0.9);
		if (pose === 'dim') draw(s, T([[26, 16.6], [27.6, 15.9], [29.2, 16.4]]), 0.9);
		else draw(s, T([[26, 15.4], [27.8, 16.6], [29.4, 15]]), 0.9);

		fill(s, T(b.armFront), HOODIE, 1.2);
		fill(s, hand(b.handFront), SKIN, 1);

		// The device: a brass case on a strap, a glowing face, a wind-up key on its back edge.
		draw(s, T([[26.6, 20.4], [23.4, 23.4]]), 1.6);
		draw(s, T([[20.8, 30.6], [17.8, 35]]), 1.6);
		fill(s, T(ellipse(23, 27, 3.9, 3.9, 20)), BRASS, 1.2);
		fill(s, T(ellipse(23, 27, 2.6, 2.6, 18)), pose === 'dim' ? DIM : pose === 'wind' ? BRIGHT : FACE, 0.8);
		if (pose !== 'dim') {
			draw(s, T([[23, 27], [23, 25.2]]), 0.7);
			draw(s, T([[23, 27], [24.4, 27.6]]), 0.7);
		}
		draw(s, T([[19.2, 27], [17.4, 27]]), 1);
		const wings = pose === 'wind'
			? [ellipse(16.2, 25.6, 0.7, 1.4, 10), ellipse(16.2, 28.4, 0.7, 1.4, 10)]
			: [ellipse(16.6, 25.8, 1.2, 1, 10), ellipse(16.6, 28.2, 1.2, 1, 10)];
		for (const wing of wings) fill(s, T(wing), BRASS, 0.8);
		fill(s, hand(b.handBack), SKIN, 1);
		if (pose === 'wind') {
			// Two arrows turning back round the dial.
			for (const from of [200, 20]) {
				const curve = arc(23, 27, 6.8, 6.8, from + 110, from, 12);
				draw(s, T(curve), 1);
				const [hx, hy] = curve.at(-1) ?? [0, 0];
				const a = ((from - 90) * Math.PI) / 180;
				draw(s, T([[hx + Math.cos(a + 0.7) * 1.8, hy + Math.sin(a + 0.7) * 1.8], [hx, hy], [hx + Math.cos(a - 0.7) * 1.8, hy + Math.sin(a - 0.7) * 1.8]]), 1);
			}
		}
	});
}

function kids(): string {
	const s = sheet(7301);
	const marks = (['ready', 'wind', 'dim'] as const).map((pose, k) => kid(s, pose, k * 80)).join('');
	return finish(s, '0 0 240 104', [], marks);
}

// Chalk: a broken line, in runs of a few units with small gaps.
function chalkLine(s: Sheet, pts: P[], w: number): void {
	const path = [...pts, pts[0] ?? [0, 0]];
	const rnd = seeded(s.seed++);
	const fine: P[] = [];
	for (let i = 0; i < path.length - 1; i++) {
		const [ax, ay] = path[i] ?? [0, 0];
		const [bx, by] = path[i + 1] ?? [0, 0];
		const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 1.2));
		for (let k = 0; k < steps; k++) fine.push([ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps]);
	}
	let i = 0;
	while (i < fine.length - 1) {
		const run = 5 + Math.floor(rnd() * 10);
		const piece = fine.slice(i, i + run + 1);
		if (piece.length > 1) s.ink += line(piece, { w, seed: s.seed++, over: 1 });
		i += run + 1 + Math.floor(rnd() * 2);
	}
}

// Where she stood: her outline in dashed chalk, and the same outline still glowing.
function outlines(): string {
	const b = body('ready');
	const parts: P[][] = [b.hair, b.head, b.scarf, b.tail, b.torso, b.shorts, b.front, b.back, b.shoeFront, b.shoeBack, b.armFront, b.armBack, ellipse(...b.handFront, 1.8, 1.7, 12), ellipse(...b.handBack, 1.8, 1.7, 12)];
	const chalk = sheet(7501);
	for (const part of parts) chalkLine(chalk, twice(part, 0), 1.3);
	const glow = sheet(7601);
	for (const part of parts) dab(glow, twice(part, 80), HALO);
	for (const part of parts) {
		const shape = twice(part, 80);
		glow.ink += line([...shape, shape[0] ?? [0, 0]], { w: 1.6, seed: glow.seed++, over: 1 });
	}
	const style = '<style>.c{fill:#4f9bd9}@media(prefers-color-scheme:dark){.c{fill:#8ccaf4}}</style>';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 104">${style}${glow.wash}<path class="c" d="${chalk.ink}${glow.ink}"/></svg>`;
}

write('chalk-alley-city', city());
write('chalk-alley-kid', kids());
write('chalk-alley-marks', outlines());
