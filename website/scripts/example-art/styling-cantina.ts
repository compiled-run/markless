// The desert cantina booth, for the Styling "send a number to your CSS" sample: an adobe alcove with a band in the haze, a smuggler leaning back, a green hunter leaning in with a blaster (and the same hunter slumped over the table), a round table with a glowing lamp, both pairs of eyes, a flash in the dark, and the booth's light slider with its knob.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 180 with the floor at y 150. The table is centred on x 100, its top at y 114; the lamp glows at (100, 100). The smuggler sits at x 34 with his head at (31, 60); the hunter sits at x 166 with his head at (158, 60). The light slider's plate is x 194 to 234, y 44 to 136, as in the dinner take, so the same CSS places the input.
const VIEW = '0 0 240 180';
const FLOOR = 150;
const LAMP: P = [100, 100];
const ADOBE = '#e9cf9f';
const SHIRT = '#f4efe2';
const VEST = '#857463';
const SKIN = '#f1d3b4';
const SAND = '#cdb88f';
const METAL = '#c9c3b6';
const AMBER = '#e2a04f';
const WHITE = '#fbf6ea';
const DARK = '#2d2a24';

const arch = (inset = 0): P[] => [[8 + inset, FLOOR], ...arc(98, 70, 90 - inset, 64 - inset, 180, 360, 28), [188 - inset, FLOOR]];

// Nests several full-scene drawings into one, first at the back.
const stack = (...layers: string[]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW}">${layers.map((layer) => layer.replace('<svg xmlns="http://www.w3.org/2000/svg" ', '<svg ')).join('')}</svg>`;

// The alcove: adobe wall round an arch, the haze behind with a band on a low stage, the booth's benches and the sandy floor.
function back(): string {
	const s = sheet(6101);
	let marks = '';
	const wall: P[] = [[0, 0], [240, 0], [240, FLOOR], [188, FLOOR], ...arch().slice(1, -1).reverse(), [8, FLOOR], [0, FLOOR]];
	dab(s, wall, ADOBE);
	marks += onAccent(s, () => {
		loop(s, box(1.5, 1.5, 238.5, 178.5), 1.8);
		draw(s, arch(), 1.7);
		draw(s, arch(6), 1);
		for (const [x, y] of [[20, 8], [180, 10], [214, 24], [228, 146], [204, 148], [4, 40], [170, 2], [30, 2]] as P[]) dot(s, x, y, 0.7);
		draw(s, [[206, 16], [210, 22], [208, 28], [212, 34]], 0.7);
		draw(s, [[14, 12], [18, 18], [16, 22]], 0.7);
	});

	// Haze: a few drifting strokes over the back of the room.
	for (const y of [26, 34, 78]) draw(s, Array.from({ length: 13 }, (_, i): P => [60 + i * 6, y + Math.sin(i * 0.9) * 1.2]), 0.5);

	// The band, small and far off, on a low stage.
	draw(s, [[60, 66], [140, 66.4]], 1);
	for (const [i, x] of [70, 85, 100, 115, 130].entries()) {
		const head = ellipse(x, 47, 3.6, 4.4, 14);
		const body: P[] = [[x - 2.6, 52], [x + 2.6, 52], [x + 4, 66], [x - 4, 66]];
		loop(s, head, 0.8);
		loop(s, body, 0.8);
		shade(s, body, 0.6, 1.6);
		dot(s, x - 1.3, 46.5, 0.8);
		dot(s, x + 1.3, 46.5, 0.8);
		const lean = i % 2 ? 1 : -1;
		draw(s, [[x + lean * 1.5, 50], [x + lean * 6, 58], [x + lean * 7.5, 58.5]], 0.7);
		loop(s, ellipse(x + lean * 8, 59, 1.4, 1.8, 8), 0.6);
	}

	// Benches: a high back and a seat on each side of the table.
	for (const [x0, x1, back0, back1] of [[10, 60, 10, 18], [140, 186, 178, 186]] as const) {
		loop(s, roundRect(back0, 72, back1, 128, 3), 1.3);
		loop(s, roundRect(x0, 124, x1, 134, 3), 1.3);
		for (const x of [x0 + 6, x1 - 6]) draw(s, [[x, 134], [x, FLOOR]], 1.2);
	}

	draw(s, [[8, FLOOR], [188, FLOOR]], 1.4);
	for (const [x, y] of [[30, 160], [70, 170], [120, 164], [150, 174], [210, 162], [190, 172], [96, 176]] as P[]) draw(s, [[x, y], [x + 5, y + 0.3]], 0.5);
	return finish(s, VIEW, [box(0, 0, 240, 180)], marks);
}

// The smuggler, leaning back in his seat, one arm along the bench, the other hand down out of sight under the table.
function smuggler(): string {
	const s = sheet(6201);
	const face = ellipse(31, 60, 12, 14, 28);
	const hair: P[] = [[18, 60], ...arc(31, 58, 14, 15, 180, 330, 12), [46, 52], [42, 50], [36, 52], [28, 50], [22, 54], [19, 62]];
	const shirt: P[] = [[33, 76], [19, 84], [22, 120], [48, 120], [47, 85]];
	const vest = [[[19, 84], [28, 79], [30, 120], [22, 120]], [[47, 85], [38, 79], [36, 120], [48, 120]]] as P[][];
	const near: P[] = [[44, 86], [50, 86], [58, 104], [66, 121], [60, 122], [52, 106]];
	const far: P[] = [[20, 84], [25, 90], [18, 104], [16, 120], [11, 120], [13, 100]];
	const lap: P[] = [[20, 119], [52, 119], [52, 129], [20, 129]];
	const shins = [[[24, 129], [32, 129], [30, 154], [22, 154]], [[40, 129], [48, 129], [52, 154], [44, 154]]] as P[][];
	const boots = [ellipse(25, 155, 7, 3, 12), ellipse(50, 155, 7, 3, 12)];
	const neck: P[] = [[28, 72], [36, 72], [36, 79], [28, 79]];

	for (const part of [face, neck]) dab(s, part, SKIN);
	for (const part of [shirt, near, far]) dab(s, part, SHIRT);
	for (const part of vest) dab(s, part, VEST);
	for (const part of [lap, ...shins]) dab(s, part, '#8f8473');
	dab(s, hair, '#9a7652');
	const marks = onAccent(s, () => {
		loop(s, shirt, 1.5);
		for (const part of vest) {
			loop(s, part, 1.3);
			shade(s, part, -0.9, 1.6);
		}
		draw(s, [[28, 79], [33, 88], [38, 79]], 1.1);
		loop(s, near, 1.2);
		loop(s, far, 1.2);
		loop(s, ellipse(13.5, 122, 3.4, 2.6, 10), 1);
		loop(s, lap, 1.3);
		draw(s, [[20, 117], [50, 117]], 0.9);
		for (const part of shins) loop(s, part, 1.2);
		for (const boot of boots) {
			loop(s, boot, 1.3);
			shade(s, boot, -0.9, 1.1);
		}
		draw(s, [[28, 73], [28, 79]], 1.1);
		draw(s, [[36, 73], [36, 79]], 1.1);
		loop(s, face, 1.5);
		draw(s, arc(18.5, 61, 2.6, 4, 90, 270, 6), 1);
		draw(s, [[33, 60], [35, 66], [32, 66.5]], 1);
		// One brow up, the other level; a crooked smile.
		draw(s, [[23, 53], [27, 51.5], [30, 52.5]], 1.1);
		draw(s, [[33, 53.5], [39, 53.5]], 1.1);
		draw(s, [[26, 70], [32, 71], [37, 68]], 1.1);
		loop(s, hair, 1.3);
		shade(s, hair, 0.5, 2.2);
	});
	const paper = [face, hair, shirt, near, far, lap, ...shins, ...boots, neck];
	return finish(s, VIEW, paper, marks);
}

// The round table on one leg, the lamp's stand, his tankard and the hunter's tall glass.
function table(): string {
	const s = sheet(6301);
	const top: P[] = [...arc(100, 114, 38, 6, 180, 360, 18), [138, 118], ...arc(100, 118, 38, 6, 0, 180, 18), [62, 114]];
	const leg: P[] = [[96, 123], [104, 123], [104, 146], [96, 146]];
	const foot = ellipse(100, 148, 15, 3, 16);
	const mug = roundRect(70, 98, 81, 112, 1.5);
	const glass: P[] = [[128, 96], [136, 96], [135, 112], [129, 112]];
	dab(s, mug, AMBER);
	dab(s, glass, GREEN);
	const marks = onAccent(s, () => {
		loop(s, mug, 1.3);
		draw(s, arc(81, 105, 4, 4.5, 270, 450, 8), 1.2);
		for (const x of [74, 77]) draw(s, [[x, 100], [x, 110]], 0.6);
		loop(s, glass, 1.2);
		draw(s, [[129, 101], [135, 101]], 0.7);
	});
	loop(s, top, 1.6);
	draw(s, arc(100, 114, 38, 6, 0, 180, 18), 1);
	shade(s, [[118, 119], [138, 116], [138, 118], [124, 123]], -0.9, 1.4);
	loop(s, leg, 1.3);
	shade(s, [[100, 123], [104, 123], [104, 146], [100, 146]], -0.9, 1.5);
	loop(s, foot, 1.3);
	draw(s, [[100, 104], [100.3, 112]], 1.3);
	loop(s, ellipse(100, 112, 6, 1.6, 12), 1.1);
	return finish(s, VIEW, [top, leg, foot, mug, glass], marks);
}

// The hunter's head: round, a snout toward the smuggler, little antennae and a few spots; returns its outline for the paper.
function head(s: Sheet, cx: number, cy: number, tilt: number, droop: boolean): P[][] {
	const skull = ellipse(cx, cy, 13, 14, 28);
	const snout = ellipse(cx - 8, cy + 10 + tilt, 7, 5, 16);
	dab(s, skull, GREEN);
	dab(s, snout, GREEN);
	loop(s, skull, 1.5);
	loop(s, snout, 1.5);
	draw(s, [[cx - 14, cy + 11 + tilt], [cx - 8, cy + 12 + tilt], [cx - 3, cy + 10 + tilt]], 0.9);
	for (const [dx, dy] of [[5, 8], [8, 4], [3, 11]] as P[]) dot(s, cx + dx, cy + dy, 0.8);
	for (const side of [-1, 1]) {
		const root: P = [cx + side * 4, cy - 13];
		const tip: P = droop ? [cx + side * 4 + 8, cy - 15] : [cx + side * 6, cy - 22];
		draw(s, [root, [(root[0] + tip[0]) / 2 + side, (root[1] + tip[1]) / 2], tip], 1);
		loop(s, ellipse(tip[0], tip[1], 1.6, 1.6, 8), 0.9);
	}
	return [skull, snout];
}

// The hunter upright: leaning in, the blaster held out across the table.
function hunter(): string {
	const s = sheet(6401);
	const suit: P[] = [[160, 75], [146, 86], [150, 120], [178, 120], [176, 84]];
	const arm: P[] = [[146, 86], [150, 92], [130, 96], [128, 90]];
	const lap: P[] = [[150, 119], [180, 119], [180, 129], [150, 129]];
	const shins = [[[152, 129], [160, 129], [158, 154], [150, 154]], [[170, 129], [178, 129], [180, 154], [172, 154]]] as P[][];
	const feet = [ellipse(153, 155, 7, 3, 12), ellipse(178, 155, 7, 3, 12)];
	for (const part of [suit, arm, lap, ...shins]) dab(s, part, SAND);
	const blaster: P[] = [[108, 89], [126, 89], [126, 94], [116, 94], [114, 92], [108, 92]];
	const grip: P[] = [[121, 94], [126, 94], [125, 101], [121, 100]];
	let paper: P[] = [suit, arm, lap, ...shins, ...feet, blaster, grip];
	const marks = onAccent(s, () => {
		loop(s, suit, 1.5);
		draw(s, [[156, 78], [162, 92], [168, 79]], 1);
		draw(s, [[150, 116], [178, 116]], 0.9);
		loop(s, arm, 1.3);
		loop(s, ellipse(128, 93, 3.4, 3, 10), 1.1);
		loop(s, lap, 1.3);
		for (const part of shins) loop(s, part, 1.2);
		for (const foot of feet) loop(s, foot, 1.3);
		loop(s, ellipse(170, 112, 3, 2.6, 10), 1);
		paper = paper.concat(head(s, 158, 60, 0, false));
	});
	const metal = onAccent(s, () => {
		loop(s, blaster, 1.3);
		loop(s, grip, 1.2);
		shade(s, blaster, -0.9, 1.2);
		draw(s, [[104, 90.5], [108, 90.5]], 1.3);
	});
	return finish(s, VIEW, paper, `<path fill="${METAL}" d="${[blaster, grip].map((p) => pathOf(p, true)).join('')}"/>` + marks + metal);
}

// The hunter after the flash: folded over the table, eyes shut, the blaster dropped, a wisp of smoke going up.
function slumped(): string {
	const s = sheet(6501);
	const suit: P[] = [[140, 100], [146, 92], [158, 87], [170, 89], [177, 98], [180, 120], [152, 122], [146, 110]];
	const arm: P[] = [[140, 96], [146, 100], [140, 128], [134, 128]];
	const lap: P[] = [[150, 119], [180, 119], [180, 129], [150, 129]];
	const shins = [[[152, 129], [160, 129], [158, 154], [150, 154]], [[170, 129], [178, 129], [180, 154], [172, 154]]] as P[][];
	const feet = [ellipse(153, 155, 7, 3, 12), ellipse(178, 155, 7, 3, 12)];
	const blaster: P[] = [[106, 109], [122, 109], [122, 113], [106, 113]];
	for (const part of [suit, arm, lap, ...shins]) dab(s, part, SAND);
	let paper: P[] = [suit, arm, lap, ...shins, ...feet, blaster];
	const marks = onAccent(s, () => {
		loop(s, suit, 1.5);
		loop(s, arm, 1.3);
		loop(s, ellipse(137, 130, 3.4, 3, 10), 1.1);
		loop(s, lap, 1.3);
		for (const part of shins) loop(s, part, 1.2);
		for (const foot of feet) loop(s, foot, 1.3);
		paper = paper.concat(head(s, 134, 100, 3, true));
		// Eyes shut.
		for (const x of [128, 139]) draw(s, arc(x, 97, 3.5, 1.6, 20, 160, 6), 1.1);
		loop(s, blaster, 1.2);
	});
	// The smoke curls up from his back.
	const wisp = sheet(6551);
	draw(wisp, Array.from({ length: 22 }, (_, i): P => [156 + Math.sin(i * 0.75) * 4 + i * 0.3, 88 - i * 2.4]), 0.9);
	draw(wisp, Array.from({ length: 12 }, (_, i): P => [150 + Math.sin(i * 0.9 + 1) * 3, 84 - i * 2.2]), 0.7);
	return finish(s, VIEW, paper, `<path fill="${METAL}" d="${pathOf(blaster, true)}"/>` + marks + `<path class="i" d="${wisp.ink}"/>`);
}

// The lamp's glowing shade, which the dimmer never touches.
function lamp(): string {
	const s = sheet(6601);
	const shade: P[] = [...arc(100, 104, 8, 8, 180, 360, 12), [108, 104], [92, 104]];
	dab(s, shade, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, shade, 1.2);
		draw(s, [[94, 101], [106, 101]], 0.6);
	});
	return finish(s, VIEW, [], marks);
}

// The lamp's glow: rings of warm light and a pool of it on the table.
function glow(): string {
	const [x, y] = LAMP;
	const ring = (rx: number, ry: number, cy: number, o: number, seed: number) => `<path fill="${YELLOW}" opacity="${o}" d="${wash(ellipse(x, cy, rx, ry, 28), seed, 0, 2)}"/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW}">${ring(70, 58, y + 6, 0.08, 1)}${ring(54, 44, y + 4, 0.1, 5)}${ring(40, 32, y + 3, 0.13, 2)}${ring(27, 22, y + 2, 0.18, 6)}${ring(16, 13, y + 1, 0.26, 3)}${ring(36, 5, 114, 0.35, 4)}</svg>`;
}

// His eyes: narrowed, looking across at the hunter.
function hisEyes(): string {
	const s = sheet(6701);
	const lids = [26, 36].map((x): P[] => [[x - 3.4, 59.5], [x, 57.8], [x + 3.4, 59.5], [x, 61]]);
	const marks = onAccent(s, () => {
		for (const [i, x] of [26, 36].entries()) {
			const lid = lids[i] ?? [];
			loop(s, lid, 0.8);
			draw(s, [[x - 3.8, 58.6], [x, 57.2], [x + 3.8, 58.4]], 1.2);
			dot(s, x + 1.3, 59.5, 1.1);
		}
	});
	return finish(s, VIEW, [], `<path fill="${WHITE}" d="${lids.map((p) => pathOf(p, true)).join('')}"/>` + marks);
}

// The hunter's eyes: big, round and dark, with a pale rim and a glint so they show in the dark.
function hunterEyes(): string {
	const eyes = [ellipse(152, 56, 4.4, 5.4, 18), ellipse(163, 56, 4.4, 5.4, 18)];
	const rims = [ellipse(152, 56, 5.4, 6.4, 18), ellipse(163, 56, 5.4, 6.4, 18)];
	const glints = [ellipse(150.6, 54, 1.2, 1.4, 8), ellipse(161.6, 54, 1.2, 1.4, 8)];
	const path = (parts: P[][]) => parts.map((p) => pathOf(p, true)).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW}"><path fill="${WHITE}" d="${path(rims)}"/><path fill="${DARK}" d="${path(eyes)}"/><path fill="${WHITE}" d="${path(glints)}"/></svg>`;
}

// One flash in the dark, low under the table's edge.
function flash(): string {
	const s = sheet(6801);
	const [x, y] = [76, 121];
	const burst: P[] = Array.from({ length: 18 }, (_, i) => {
		const a = (i / 18) * Math.PI * 2;
		const r = i % 2 ? 6 : 15;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8] as P;
	});
	dab(s, burst, YELLOW);
	const marks = onAccent(s, () => loop(s, burst, 1));
	const blaze = `<path fill="${WHITE}" opacity=".35" d="${wash(ellipse(x, y, 80, 60, 30), 7, 0, 3)}"/>`;
	return finish(s, VIEW, [], marks).replace('</style>', `</style>${blaze}`);
}

// The booth's light slider: a worn metal plate with bolts, vents, a slot and level marks.
function plate(): string {
	const s = sheet(6901);
	const face: P[] = [[198, 44], [230, 44], [234, 48], [234, 132], [230, 136], [198, 136], [194, 132], [194, 48]];
	dab(s, face, METAL);
	const marks = onAccent(s, () => {
		loop(s, face, 1.7);
		loop(s, [[197, 47], [231, 47], [231, 133], [197, 133]], 0.7);
		for (const [bx, by] of [[199, 52], [229, 52], [199, 128], [229, 128]] as P[]) {
			loop(s, ellipse(bx, by, 1.8, 1.8, 8), 0.8);
			dot(s, bx, by, 0.6);
		}
		const slot = roundRect(211, 58, 217, 122, 2);
		loop(s, slot, 1.2);
		shade(s, slot, -0.9, 1);
		for (let i = 0; i < 7; i++) {
			const y = 116 - i * 9;
			loop(s, [[200, y], [200 + 2 + i * 0.9, y], [200 + 2 + i * 0.9, y + 3], [200, y + 3]], 0.7);
		}
		for (const y of [62, 66, 70]) draw(s, [[221, y], [229, y]], 0.8);
		draw(s, [[222, 100], [226, 108]], 0.5);
		draw(s, [[203, 128], [210, 126]], 0.5);
	});
	return finish(s, VIEW, [face], marks);
}

// The knob, 34 x 16: a chunky block with a centre line and grip ridges.
function knob(): string {
	const s = sheet(6951);
	const body: P[] = [[4, 1.5], [30, 1.5], [32.5, 4], [32.5, 12], [30, 14.5], [4, 14.5], [1.5, 12], [1.5, 4]];
	dab(s, body, METAL);
	const marks = onAccent(s, () => {
		loop(s, body, 1.6);
		draw(s, [[4, 8], [30, 8]], 1.1);
		for (const x of [9, 13, 21, 25]) draw(s, [[x, 3.5], [x, 6]], 0.8);
		shade(s, [[2, 10.5], [32, 10.5], [32, 13.5], [2, 13.5]], -0.9, 1.2);
	});
	return finish(s, '0 0 34 16', [body], marks);
}

write('st-cantina-room', stack(back(), smuggler(), table()));
write('st-cantina-hunter', hunter());
write('st-cantina-slumped', slumped());
write('st-cantina-lamp', lamp());
write('st-cantina-glow', glow());
write('st-cantina-his-eyes', hisEyes());
write('st-cantina-hunter-eyes', hunterEyes());
write('st-cantina-flash', flash());
write('st-cantina-plate', plate());
write('st-cantina-knob', knob());
