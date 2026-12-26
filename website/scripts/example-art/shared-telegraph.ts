// Two ships' telegraphs, for the Shared "give each group its own copy" take: a harbour tug cut away to show the wheelhouse with its brass engine-order telegraph, and the engine room with the repeater, the gong, the engine and the bronze propeller.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const BRASS = '#e7bb55';
const WOOD = '#d9a86c';
const STEEL = '#cfd6dc';
const ASTERN = '#f3b8a8';
const ORANGE = '#f4a259';

// The ship is 240 x 222: deck at y 124, waterline at 176, keel at 208. The telegraph's pivot is at (160, 64), the repeater's at (170, 160), the propeller's hub at (40, 188).
const DECK = 124;
const WATER = 176;
const KEEL = 208;
const TELEGRAPH: P = [160, 70];
const REPEATER: P = [170, 160];

const rad = (deg: number) => (deg * Math.PI) / 180;
// A point at `r` from the centre, `deg` clockwise from straight up.
const polar = ([cx, cy]: P, r: number, deg: number): P => [cx + Math.sin(rad(deg)) * r, cy - Math.cos(rad(deg)) * r];
const solid = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
const paper = (s: Sheet, poly: P[]) => void (s.wash += `<path class="p" d="${pathOf(poly, true)}"/>`);
const ring = (c: P, r0: number, r1: number, from: number, to: number): P[] => {
	const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 5));
	const out = Array.from({ length: steps + 1 }, (_, i) => polar(c, r1, from + ((to - from) * i) / steps));
	const back = Array.from({ length: steps + 1 }, (_, i) => polar(c, r0, to - ((to - from) * i) / steps));
	return [...out, ...back];
};

// The eleven orders, Stop at the top, the ahead side towards the bow; 25 degrees apart.
const LABELS: string[][] = [
	['FINISHED', 'WITH', 'ENGINES'],
	['FULL'],
	['HALF'],
	['SLOW'],
	['DEAD', 'SLOW'],
	['STOP'],
	['DEAD', 'SLOW'],
	['SLOW'],
	['HALF'],
	['FULL'],
	['STAND', 'BY'],
];
const STEP = 25;
const angleOf = (i: number) => (i - 5) * STEP;
const sectorColour = (i: number) => (i === 5 ? YELLOW : i === 0 || i === 10 ? WOOD : i < 5 ? ASTERN : CREAM);

function text(x: number, y: number, deg: number, lines: string[], size: number): string {
	const gap = size * 1.05;
	return (
		`<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg.toFixed(1)})">` +
		lines.map((line, k) => `<text class="oa" y="${((k - (lines.length - 1) / 2) * gap).toFixed(2)}" font-size="${size}" font-family="Georgia, 'Times New Roman', serif" font-weight="700" text-anchor="middle" dominant-baseline="central" letter-spacing=".2">${line}</text>`).join('') +
		'</g>'
	);
}

// A dial face of radius r: brass rim, the eleven sectors with their words, AHEAD and ASTERN round the boss.
function dialFace(s: Sheet, c: P, r: number, words: boolean): string {
	const rim = r + r * 0.15;
	const boss = r * 0.3;
	solid(s, ellipse(c[0], c[1], rim, rim, 48), BRASS);
	solid(s, ellipse(c[0], c[1], r, r, 48), BRASS);
	LABELS.forEach((_, i) => solid(s, ring(c, boss, r, angleOf(i) - STEP / 2, angleOf(i) + STEP / 2), sectorColour(i)));
	const marks = [
		onAccent(s, () => {
			loop(s, ellipse(c[0], c[1], rim, rim, 48), 1.6);
			loop(s, ellipse(c[0], c[1], r, r, 48), 1.1);
			loop(s, ellipse(c[0], c[1], boss, boss, 24), 0.9);
			for (let i = 0; i <= LABELS.length; i++) {
				const a = angleOf(i) - STEP / 2;
				draw(s, [polar(c, boss, a), polar(c, r, a)], 0.7);
			}
			for (const a of [0, 60, 120, 180, 240, 300]) dot(s, ...polar(c, rim - r * 0.075, a + 30), 0.9);
			shade(s, ring(c, r, rim, 150, 210), 0.4, 2);
		}),
	];
	if (words) {
		const size = r * 0.105;
		LABELS.forEach((lines, i) => {
			const a = angleOf(i);
			const [x, y] = polar(c, r * 0.66, a);
			marks.push(text(x, y, a <= 0 ? a + 90 : a - 90, lines, lines.length > 2 ? size * 0.82 : size));
		});
		// AHEAD and ASTERN round the boss, each on its own side, clockwise.
		const band = r * 0.24;
		const font = "font-family=\"Georgia, 'Times New Roman', serif\" font-weight=\"700\"";
		for (const [side, from, to, word] of [['l', -150, -30, 'ASTERN'], ['r', 30, 150, 'AHEAD']] as const) {
			const id = `sh-tg-${side}${c[0]}`;
			const [x0, y0] = polar(c, band, from);
			const [x1, y1] = polar(c, band, to);
			marks.push(
				`<defs><path id="${id}" d="M${x0.toFixed(2)} ${y0.toFixed(2)}A${band} ${band} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}"/></defs>` +
					`<text class="oa" font-size="${(r * 0.085).toFixed(2)}" ${font} letter-spacing=".3"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${word}</textPath></text>`,
			);
		}
	}
	return marks.join('');
}

// One tug, its hull washed in `hull`.
function ship(hull: string, seed: number): string {
	const s = sheet(seed);
	const marks: string[] = [];

	// The harbour's surface each side of the hull, and a few ripples under it round the stern.
	for (const [x0, x1] of [[0, 52], [230, 240]] as const) {
		const wave: P[] = [];
		for (let x = x0; x <= x1; x += 2) wave.push([x, WATER + Math.sin(x / 5) * 1.1]);
		draw(s, wave, 1.3);
	}
	for (const [x, y] of [[6, 186], [10, 200], [4, 214], [70, 216], [150, 218], [210, 214]] as const) draw(s, [[x, y], [x + 4, y - 1.4], [x + 8, y]], 0.6);

	// The hull: a raked stem at the bow, the counter stern over the rudder and the skeg.
	const shell: P[] = [[30, DECK], [236, DECK], [234, 150], [224, 186], [206, KEEL], [62, KEEL], [56, 176], [44, 168], [30, 150]];
	const below: P[] = [[52, WATER], [230, WATER], [224, 186], [206, KEEL], [62, KEEL], [56, 176]];
	const room: P[] = box(66, 130, 190, 202);
	dab(s, shell, hull);
	dab(s, below, RED);
	paper(s, room);
	loop(s, shell, 1.8);
	marks.push(
		onAccent(s, () => {
			draw(s, [[30, DECK + 4], [234, DECK + 4]], 1);
			draw(s, [[56, WATER], [66, WATER]], 1);
			draw(s, [[190, WATER], [230, WATER]], 1);
			shade(s, [[194, DECK + 5], [234, DECK + 5], [233, 150], [224, 175], [194, 175]], -0.9, 3.4);
			for (const x of [36, 48]) loop(s, ellipse(x, 140, 3, 3, 12), 0.9);
		}),
	);
	// The rudder behind the propeller, and the skeg it hangs from.
	const rudder: P[] = [[22, 168], [30, 168], [30, 206], [22, 202]];
	dab(s, rudder, RED);
	marks.push(onAccent(s, () => loop(s, rudder, 1.3)));
	draw(s, [[30, 150], [26, 168]], 1.3);
	draw(s, [[54, 188], [62, 188]], 1.4);

	// The engine room, cut open: a ladder, the engine on its bed, the exhaust going up, the gong and the repeater.
	loop(s, room, 1.6);
	draw(s, [[66, 196], [190, 196]], 1);
	for (const x of [70, 78]) draw(s, [[x, 132], [x, 196]], 1);
	for (let y = 138; y < 196; y += 8) draw(s, [[70, y], [78, y]], 0.8);
	const engine: P[] = [[90, 160], [142, 160], [146, 196], [86, 196]];
	dab(s, engine, GREEN);
	const heads = [0, 1, 2, 3].map((k) => roundRect(92 + k * 12.5, 148, 102 + k * 12.5, 160, 2));
	for (const head of heads) dab(s, head, STEEL);
	marks.push(
		onAccent(s, () => {
			loop(s, engine, 1.5);
			for (const head of heads) loop(s, head, 1);
			draw(s, [[90, 172], [142, 172]], 0.8);
			shade(s, [[130, 161], [142, 161], [145, 195], [131, 195]], -0.9, 2.6);
			for (const x of [100, 116, 132]) dot(s, x, 184, 1.2);
		}),
	);
	draw(s, [[66, 188], [86, 188]], 1.6);
	loop(s, box(110, 131, 118, 148), 1.2);
	shade(s, box(111, 132, 117, 147), -0.9, 2);
	// The telegraph's gong over the repeater.
	const gong = [...arc(152, 142, 7, 7, 180, 360, 10), [159, 146], [145, 146]] as P[];
	dab(s, gong, BRASS);
	marks.push(onAccent(s, () => loop(s, gong, 1.1)));
	draw(s, [[152, 135], [152, 131]], 1);
	dot(s, 152, 148, 1.3);
	draw(s, [[REPEATER[0], 178], [REPEATER[0], 196]], 1.4);
	marks.push(dialFace(s, REPEATER, 14, true));
	dot(s, REPEATER[0], REPEATER[1], 1.4);

	// The wheelhouse: roof and overhang, the aft wall, the raked front windows, the back wall's windows onto the harbour.
	const roof: P[] = [[78, 4], [240, 4], [236, 11], [82, 11]];
	const aft: P[] = [[84, 11], [92, 11], [92, DECK], [84, DECK]];
	const front: P[] = [[220, 11], [236, 11], [232, DECK], [216, DECK]];
	const inside: P[] = [[92, 11], [220, 11], [216, DECK], [92, DECK]];
	paper(s, inside);
	for (const part of [roof, aft, front]) dab(s, part, CREAM);
	marks.push(
		onAccent(s, () => {
			for (const part of [roof, aft, front]) loop(s, part, 1.4);
			draw(s, [[222, 40], [234, 40]], 0.9);
			draw(s, [[219, 80], [232, 80]], 0.9);
			loop(s, ellipse(88, 40, 2, 2, 10), 0.8);
		}),
	);
	for (const [x0, x1] of [[98, 120], [196, 214]]) loop(s, box(x0, 22, x1, 50), 1.2);
	// Through the windows: a dockside crane, and the lighthouse on the breakwater.
	draw(s, [[104, 50], [104, 30], [119, 26]], 0.8);
	draw(s, [[104, 30], [100, 28], [104, 26]], 0.8);
	draw(s, [[116, 27], [116, 36]], 0.5);
	draw(s, [[198, 46], [213, 46]], 0.6);
	loop(s, [[203, 46], [204.5, 32], [207.5, 32], [209, 46]], 0.8);
	dab(s, box(203.5, 28, 208.5, 32), YELLOW);
	marks.push(onAccent(s, () => loop(s, box(203.5, 28, 208.5, 32), 0.7)));
	draw(s, [[92, 56], [216, 56]], 0.6);
	// The mast and its light.
	draw(s, [[120, 4], [120, -6]], 1.2);
	dab(s, ellipse(120, -8, 2.4, 2.4, 10), YELLOW);
	marks.push(onAccent(s, () => loop(s, ellipse(120, -8, 2.4, 2.4, 10), 0.8)));
	// The towing bitt aft, a line round it.
	loop(s, box(42, 114, 50, DECK), 1.2);
	draw(s, [[40, 114], [52, 114]], 1.4);
	draw(s, [[38, 118], [46, 116], [54, 118], [46, 121], [38, 118]], 0.8);
	// A lifebuoy on the aft wall.
	const buoy = ellipse(70, 92, 9, 9, 28);
	dab(s, buoy, PINK);
	paper(s, ellipse(70, 92, 4.2, 4.2, 18));
	marks.push(
		onAccent(s, () => {
			loop(s, buoy, 1.2);
			loop(s, ellipse(70, 92, 4.2, 4.2, 18), 1);
			for (const a of [45, 135, 225, 315]) draw(s, [polar([70, 92], 4.2, a), polar([70, 92], 9, a)], 1.6);
		}),
	);

	// The telegraph's pedestal: a fluted column on a flared foot, under the head.
	const column: P[] = [[154, 106], [166, 106], [167, 118], [153, 118]];
	const foot: P[] = [[148, 118], [172, 118], [176, DECK], [144, DECK]];
	dab(s, column, BRASS);
	dab(s, foot, BRASS);
	marks.push(
		onAccent(s, () => {
			loop(s, column, 1.3);
			loop(s, foot, 1.3);
			for (const x of [157, 160, 163]) draw(s, [[x, 109], [x, 116]], 0.5);
		}),
	);
	marks.push(dialFace(s, TELEGRAPH, 34, true));

	return finish(s, '0 -12 240 234', [], marks.join(''));
}

// The handle, 120 x 120 round the pivot: a brass boss, a frame that rings the chosen word, the arm past the rim and the wooden grip.
function handle(): string {
	const s = sheet(9301);
	const frame: P[] = [[54, 49], [54, 22], [66, 22], [66, 49]];
	const arm: P[] = [[57, 22], [57.5, 12], [62.5, 12], [63, 22]];
	const grip = roundRect(55, 3, 65, 14, 4.5);
	const boss = ellipse(60, 60, 6.5, 6.5, 22);
	dab(s, arm, BRASS);
	dab(s, grip, WOOD);
	dab(s, boss, BRASS);
	dab(s, box(58.5, 49, 61.5, 54), BRASS);
	const marks = onAccent(s, () => {
		loop(s, frame, 1.8);
		loop(s, arm, 1.2);
		loop(s, grip, 1.4);
		draw(s, [[57, 7], [63, 7]], 0.6);
		draw(s, [[57, 10.5], [63, 10.5]], 0.6);
		loop(s, boss, 1.4);
		dot(s, 60, 60, 1.6);
		draw(s, [[60, 49], [60, 54]], 2.2);
	});
	return finish(s, '0 0 120 120', [], marks);
}

// The repeater's pointer, 40 x 40 round its pivot.
function pointer(): string {
	const s = sheet(9401);
	const frame: P[] = [[17.4, 15], [17.4, 5.6], [22.6, 5.6], [22.6, 15]];
	const marks = onAccent(s, () => {
		loop(s, frame, 1.3);
		draw(s, [[20, 15], [20, 20]], 1.4);
		dot(s, 20, 20, 1.8);
	});
	return finish(s, '0 0 40 40', [], marks);
}

// The propeller seen from astern, 30 x 30: three bronze blades round the hub.
function propeller(): string {
	const s = sheet(9501);
	const c: P = [15, 15];
	const blades = [0, 120, 240].map((a) => [polar(c, 3, a - 40), polar(c, 12, a - 20), polar(c, 13.5, a + 5), polar(c, 9, a + 30), polar(c, 3, a + 40)] as P[]);
	for (const blade of blades) dab(s, blade, BRASS);
	const marks = onAccent(s, () => {
		for (const blade of blades) loop(s, blade, 1.2);
		for (const blade of blades) shade(s, blade.slice(1, 4).concat([c]), 0.6, 2.2);
		loop(s, ellipse(15, 15, 3.4, 3.4, 14), 1.2);
	});
	return finish(s, '0 0 30 30', [], marks);
}

// Churned water behind a turning propeller, 32 x 36.
function wake(): string {
	const s = sheet(9601);
	for (const [x, y, r] of [[8, 8, 3], [16, 14, 2.2], [6, 20, 2.6], [20, 26, 2], [10, 30, 3.2], [24, 6, 1.6], [26, 18, 2.6]] as const) draw(s, arc(x, y, r, r, 30, 330, 10), 0.9);
	for (const y of [12, 22, 28]) draw(s, [[2, y], [6, y - 1.5], [10, y], [14, y - 1.5]], 0.7);
	return finish(s, '0 0 32 36', []);
}

write('sh-telegraph-amaru', ship(BLUE, 9101));
write('sh-telegraph-kaze', ship(ORANGE, 9201));
write('sh-telegraph-handle', handle());
write('sh-telegraph-pointer', pointer());
write('sh-telegraph-propeller', propeller());
write('sh-telegraph-wake', wake());
