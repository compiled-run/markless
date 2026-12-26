// Her desk close up, for the Elements "label" sticky-notes take: the window at dusk with fairy lights over it and the ginger cat on the sill, and on the desk a lamp, an electric kettle on its base, a little transistor radio and her mug. Each thing's switch has two frames (off, on); the light, the steam, the dial's glow, the lit bulbs and the tea are their own layers.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';
import { GINGER, SCARF, place, sillAt, smooth, windowAt } from './elements-label2-room.ts';

// The desk is 240 x 160: the wall down to y 104, the desk top to its front edge at y 150.
const DESK = 104;
const EDGE = 150;
const VIEW = '0 0 240 160';
const MINT = '#a8d8c0';
const SKYNOTE = '#b9d3f0';
const STEEL = '#c9ced3';
const CREAM = '#f3e6c8';

const stack = (view: string, layers: string[]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${layers.join('')}</svg>`;

/** The fairy-light string over the window: where each bulb hangs. */
const BULBS: P[] = Array.from({ length: 13 }, (_, i) => {
	const x = 68 + i * 11;
	const t = ((x - 62) % 48) / 48;
	return [x, 9 + Math.sin(t * Math.PI) * 7] as P;
});

function bulbShape([x, y]: P): P[] {
	return smooth([[x - 1.6, y + 1], [x - 2, y + 4], [x, y + 6.4], [x + 2, y + 4], [x + 1.6, y + 1]], true);
}

function cat(s: Sheet, x: number, y: number, k: number): { paper: P[][]; marks: string } {
	const body = place(smooth([[-12, 0], [-13.5, -8], [-11, -17], [-6.5, -22], [6.5, -22], [11, -17], [13.5, -8], [12, 0]], true), x, y, k);
	const head = place(ellipse(0, -28, 8.2, 7, 20), x, y, k);
	const ears = [place([[-7.6, -31], [-6.4, -40], [-1.6, -34.4]], x, y, k), place([[1.6, -34.4], [6.4, -40], [7.6, -31]], x, y, k)];
	const tail = place(smooth([[10, -2], [14, 0], [15.4, 6], [14.6, 14], [16.4, 20]]), x, y, k);
	for (const part of [body, head, ...ears]) dab(s, part, GINGER);
	const marks = onAccent(s, () => {
		loop(s, body, 1.5);
		loop(s, head, 1.3);
		for (const ear of ears) loop(s, ear, 1.1);
		draw(s, tail, 2.4);
		for (const [dy, w] of [[-19, 5], [-14, 7.5], [-9, 9]] as const) {
			draw(s, place([[-w - 2, dy - 1], [-w + 2, dy + 0.5]], x, y, k), 0.8);
			draw(s, place([[w + 2, dy - 1], [w - 2, dy + 0.5]], x, y, k), 0.8);
		}
		for (const dx of [-3, 0, 3]) draw(s, place([[dx, -34], [dx * 0.8, -30.5]], x, y, k), 0.7);
		for (const ty of [8, 14]) draw(s, place([[13.6, ty], [16.4, ty + 1]], x, y, k), 0.8);
		shade(s, place([[4, -21], [10.5, -17], [13, -8], [11.5, -1], [5, -1]], x, y, k), -0.9, 1.6);
	});
	return { paper: [body, head, ...ears], marks };
}

function wall(): string {
	const s = sheet(24101);
	let marks = windowAt(s, 64, -8, 204, 78);
	const paper = sillAt(s, 58, 210, 78);
	// The fairy lights: a wire looped along the top of the frame and a bulb in its holder every few inches.
	const wire: P[] = [];
	for (let x = 60; x <= 210; x += 2) wire.push([x, 9 + Math.sin((((x - 62) % 48) / 48) * Math.PI) * 7 - 1.4]);
	draw(s, wire, 0.8);
	for (const hook of [62, 110, 158, 206]) draw(s, arc(hook, 7, 1.6, 1.6, 180, 360, 6), 0.8);
	// The cable from the first hook to the plug switch at (42, 22) on the wall, and on down behind the lamp.
	draw(s, smooth([[62, 8], [60, 16], [58, 26]]), 0.8);
	draw(s, smooth([[42, 29], [38, 38], [36, 50], [34, 60]]), 0.8);
	for (const bulb of BULBS) {
		loop(s, bulbShape(bulb), 0.7);
		loop(s, box(bulb[0] - 1.2, bulb[1] - 1.6, bulb[0] + 1.2, bulb[1] + 1), 0.6);
	}
	const sitter = cat(s, 186, 78, 0.9);
	paper.push(...sitter.paper);
	marks += sitter.marks;
	return finish(s, VIEW, paper, marks);
}

// The lamp's base is at (34, 138); its stem rises behind the base, bends at the elbow and holds the shade over the desk.
const SHADE: P[] = [[48, 46], [66, 40], [84, 62], [70, 70]];
const MOUTH: P[] = ellipse(77, 66, 8.4, 4.2, 16).map(([x, y]): P => [x + (y - 66) * 0.5, y]);

function desk(): string {
	const s = sheet(24201);
	const paper: P[][] = [];
	let marks = '';
	const top: P[] = [[0, DESK], [240, DESK], [240, 160], [0, 160]];
	paper.push(top);
	draw(s, [[0, DESK], [240, DESK + 0.4]], 1.3);
	draw(s, [[0, EDGE], [240, EDGE + 0.4]], 1.8);
	shade(s, box(0, EDGE + 1, 240, 160), -0.9, 2);
	for (const [x, y, w] of [[18, 112, 26], [150, 109, 30], [196, 152, 30]] as const) draw(s, [[x, y], [x + w, y + 0.6]], 0.5);

	// The lamp: a weighted round base, two-part stem with a spring, the shade with its bulb.
	const baseTop = ellipse(34, 133, 17, 4.4, 20);
	const baseSide: P[] = [...arc(34, 133, 17, 4.4, 0, 180, 12), ...arc(34, 139, 17, 4.4, 180, 0, 12).reverse()].reverse();
	const lampBody = [baseTop, baseSide, SHADE];
	dab(s, baseSide, SCARF);
	dab(s, baseTop, SCARF);
	dab(s, SHADE, SCARF);
	marks += onAccent(s, () => {
		loop(s, baseTop, 1.3);
		draw(s, [[17, 133], [17, 139], ...arc(34, 139, 17, 4.4, 180, 0, 12).reverse(), [51, 133]], 1.4);
		shade(s, [[38, 137.4], [51, 133.4], [51, 139], [40, 143]], -0.9, 1.4);
		loop(s, SHADE, 1.4);
		shade(s, [[52, 46], [62, 42], [72, 56], [60, 60]], -0.9, 1.4);
	});
	for (const [dx, w] of [[0, 1.8], [2.4, 0.7]] as const) draw(s, [[28 + dx, 131], [20 + dx, 84], [50 + dx, 50]], w);
	loop(s, ellipse(21, 84, 2.2, 2.2, 10), 1);
	draw(s, Array.from({ length: 14 }, (_, i): P => [24.6 + i * 1.6 + (i % 2) * 1.2, 80 - i * 1.9]), 0.6);
	dab(s, MOUTH, CREAM);
	marks += onAccent(s, () => loop(s, MOUTH, 1.1));
	paper.push(...lampBody, MOUTH);

	// The kettle on its round base: a jug with a lid, a spout on the left and the handle on the right, its rocker at the foot of the handle.
	const plate = [...arc(116, 142, 25, 4.6, 0, 180, 12), ...arc(116, 146, 25, 4.6, 180, 0, 12).reverse()].reverse();
	const jug: P[] = smooth([[96, 141], [93.6, 120], [98.4, 104], [133.6, 104], [138.4, 120], [136, 141]], true);
	const lid: P[] = ellipse(116, 104, 17, 3.4, 18);
	const spout: P[] = smooth([[95, 112], [88, 104.6], [84, 101], [90, 101.6], [99, 106]], true);
	const handle: P[] = smooth([[134, 107], [146, 108], [151, 118], [149, 130], [138, 136], [137.4, 131], [144.6, 126], [145.6, 117], [142, 112.6], [135.4, 112]], true);
	dab(s, plate, '#9aa3ab');
	dab(s, handle, STEEL);
	dab(s, jug, STEEL);
	dab(s, spout, STEEL);
	dab(s, lid, '#9aa3ab');
	marks += onAccent(s, () => {
		draw(s, [[91, 142], [91, 146], ...arc(116, 146, 25, 4.6, 180, 0, 12).reverse(), [141, 142]], 1.3);
		draw(s, arc(116, 142, 25, 4.6, 180, 360, 14), 1.1);
		loop(s, handle, 1.3);
		loop(s, jug, 1.6);
		loop(s, spout, 1.3);
		loop(s, lid, 1.2);
		loop(s, ellipse(116, 101.4, 3.4, 1.6, 10), 1);
		// The water gauge and the shine down the steel.
		loop(s, roundRect(101, 112, 105, 134, 1.6), 0.8);
		for (const y of [118, 124, 130]) draw(s, [[105, y], [107, y]], 0.5);
		draw(s, [[128, 108], [130.6, 136]], 0.6);
		shade(s, [[131, 108], [137, 116], [137.4, 140], [133, 140]], -0.9, 1.4);
	});
	paper.push(plate, handle, jug, spout, lid);

	// Her mug, empty for now, between the lamp and the kettle.
	const mug: P[] = smooth([[67, 132], [80, 132], [79.4, 146], [67.6, 146]], true);
	const rim: P[] = ellipse(73.5, 132, 6.5, 1.8, 14);
	dab(s, mug, MINT);
	marks += onAccent(s, () => {
		loop(s, mug, 1.3);
		loop(s, rim, 0.9);
		draw(s, arc(80, 138.6, 3.4, 3.8, -80, 80, 8), 1.1);
		shade(s, [[76, 134], [79.6, 134], [79.2, 145], [76, 145]], -0.9, 1.3);
	});
	paper.push(mug, rim);

	// The transistor radio: a rounded case on little feet, a carry strap, the round speaker on the left and the dial on the right, the knob below it.
	const radio = roundRect(160, 112, 224, 146, 6, 6);
	dab(s, radio, CREAM);
	marks += onAccent(s, () => {
		loop(s, radio, 1.6);
		draw(s, [[166, 112], [170, 98], [214, 98], [218, 112]], 1.3);
		draw(s, [[168, 112], [171.4, 100.4], [212.6, 100.4], [216, 112]], 0.6);
		for (const x of [166, 214]) loop(s, box(x, 146, x + 6, 149), 0.9);
		loop(s, ellipse(180, 129, 13, 13, 26), 1.3);
		for (let i = -3; i <= 3; i++)
			for (let j = -3; j <= 3; j++) if (i * i + j * j <= 10) dot(s, 180 + i * 3.4, 129 + j * 3.4, 0.55);
		loop(s, roundRect(198, 117, 219, 127, 1.6), 1.2);
		for (let i = 0; i <= 8; i++) draw(s, [[200.4 + i * 2.25, 118.4], [200.4 + i * 2.25, i % 2 ? 120 : 121.2]], 0.45);
		draw(s, [[204, 117.6], [204, 126.4]], 0.9);
		shade(s, [[218, 118], [223, 118], [223, 144], [218, 144]], -0.9, 1.5);
		draw(s, [[198, 139], [202, 139]], 0.5);
		draw(s, [[215, 139], [219, 139]], 0.5);
	});
	paper.push(radio);

	// A notebook and a pencil at the front edge, where her hand would be.
	const book: P[] = [[96, 152.6], [100, 148], [142, 148.4], [140, 153.4]];
	dab(s, book, '#fbf6ea');
	marks += onAccent(s, () => {
		loop(s, book, 1.1);
		draw(s, [[119.6, 148.2], [118.6, 153.4]], 0.7);
		draw(s, [[146, 152], [168, 149.4]], 1.4);
		draw(s, [[168, 149.4], [171, 149]], 0.6);
	});
	paper.push(book);
	return finish(s, VIEW, paper, marks);
}

/** Two frames side by side, off then on, each `w` x `h`. */
function frames(seed: number, w: number, h: number, each: (s: Sheet, on: boolean, dx: number) => { paper: P[][]; marks: string }): string {
	const s = sheet(seed);
	const paper: P[][] = [];
	let marks = '';
	for (const [i, on] of [false, true].entries()) {
		const frame = each(s, on, i * w);
		paper.push(...frame.paper);
		marks += frame.marks;
	}
	return finish(s, `0 0 ${w * 2} ${h}`, paper, marks);
}

// The lamp's switch on its base: a round plate and a bat lever, down for off and up for on. 16 x 12.
const lampSwitch = () =>
	frames(24301, 16, 12, (s, on, dx) => {
		const plate = ellipse(dx + 8, 7.4, 5.4, 3, 14);
		dab(s, plate, '#9aa3ab');
		const tip: P = on ? [dx + 11, 1.2] : [dx + 4.6, 10.6];
		const marks = onAccent(s, () => {
			loop(s, plate, 1);
			draw(s, [[dx + 8, 7.4], tip], 1.8);
			loop(s, ellipse(tip[0], tip[1], 1.2, 1.2, 8), 0.8);
		});
		return { paper: [plate], marks };
	});

// The kettle's rocker: O at the top, I at the bottom; switched on, the I end is pressed in and the little lamp glows. 12 x 16.
const kettleSwitch = () =>
	frames(24401, 12, 16, (s, on, dx) => {
		const well = roundRect(dx + 1.6, 1.6, dx + 10.4, 14.4, 2);
		const rocker: P[] = on ? [[dx + 3, 3], [dx + 9, 3], [dx + 8.4, 13], [dx + 3.6, 13]] : [[dx + 3.6, 3], [dx + 8.4, 3], [dx + 9, 13], [dx + 3, 13]];
		dab(s, well, '#5a5f66');
		dab(s, rocker, on ? '#f6a55a' : STEEL);
		const marks = onAccent(s, () => {
			loop(s, well, 0.9);
			loop(s, rocker, 1);
			loop(s, ellipse(dx + 6, 5.6, 1.1, 1.3, 8), 0.5);
			draw(s, [[dx + 6, 9], [dx + 6, 11.4]], 0.6);
			shade(s, on ? [[dx + 3, 3], [dx + 9, 3], [dx + 8.8, 7], [dx + 3.2, 7]] : [[dx + 3.4, 9], [dx + 8.6, 9], [dx + 9, 13], [dx + 3, 13]], -0.9, 0.9);
		});
		return { paper: [well, rocker], marks };
	});

// The radio's switch is its volume knob: it clicks on past OFF. A ridged knob with a white line, the line left for off and up for on. 16 x 16.
const radioSwitch = () =>
	frames(24501, 16, 16, (s, on, dx) => {
		const knob = ellipse(dx + 8, 8, 6, 6, 18);
		dab(s, knob, '#e0a07a');
		const a = ((on ? -70 : -170) * Math.PI) / 180;
		const marks = onAccent(s, () => {
			loop(s, knob, 1.2);
			for (let i = 0; i < 12; i++) {
				const t = (i / 12) * Math.PI * 2;
				draw(s, [[dx + 8 + Math.cos(t) * 6, 8 + Math.sin(t) * 6], [dx + 8 + Math.cos(t) * 7.2, 8 + Math.sin(t) * 7.2]], 0.5);
			}
			draw(s, [[dx + 8 + Math.cos(a) * 1.6, 8 + Math.sin(a) * 1.6], [dx + 8 + Math.cos(a) * 5, 8 + Math.sin(a) * 5]], 1.4);
		});
		return { paper: [knob], marks };
	});

// A fairy-light plug switch, for the note the reader adds: a little white box on the cable with a slider. 16 x 12.
const lightsSwitch = () =>
	frames(24601, 16, 12, (s, on, dx) => {
		const body = roundRect(dx + 1.4, 2.4, dx + 14.6, 9.6, 2.4);
		dab(s, body, CREAM);
		const marks = onAccent(s, () => {
			loop(s, body, 1);
			loop(s, roundRect(dx + 4, 4.6, dx + 12, 7.4, 1.2), 0.6);
			loop(s, box(on ? dx + 8.6 : dx + 4.6, 4.4, on ? dx + 11.4 : dx + 7.4, 7.6), 0.9);
			draw(s, [[dx, 6], [dx + 1.4, 6]], 0.8);
			draw(s, [[dx + 14.6, 6], [dx + 16, 6]], 0.8);
		});
		return { paper: [body], marks };
	});

/** A sticky note, 40 x 26, slightly lifted at one corner, in the given colour. */
function note(seed: number, colour: string, lean: number): string {
	const s = sheet(seed);
	const sheetShape: P[] = [[2, 2 + lean], [38, 2 - lean], [38.4, 21], [34, 24.4], [2.4, 24 + lean * 0.5]];
	const curl: P[] = [[38.4, 21], [34.6, 20.6], [34, 24.4]];
	dab(s, sheetShape, colour);
	const marks = onAccent(s, () => {
		loop(s, sheetShape, 1.1);
		loop(s, curl, 0.7);
		shade(s, [[2.4, 2.4 + lean], [37.6, 2.4 - lean], [37.6, 5.4 - lean], [2.4, 5.4 + lean]], 0, 1.2);
	});
	return finish(s, '0 0 40 26', [sheetShape], marks);
}

// What the lamp lights: the cone from the shade's mouth to a pool on the desk, and a faint warmth over the whole room.
function glow(): string {
	const s = sheet(24701);
	const cone: P[] = smooth([[70, 64], [86, 60], [128, 112], [140, 140], [100, 150], [44, 148], [40, 120]], true);
	const bulb = ellipse(77, 66, 6, 2.8, 12);
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW}"><style>.w{fill:${YELLOW};opacity:.12}.c{fill:${YELLOW};opacity:.34}.b{fill:${YELLOW}}` +
		'@media(prefers-color-scheme:dark){.w{opacity:.1}.c{opacity:.42}}</style>' +
		`<rect class="w" width="240" height="160"/><path class="c" d="${washOf(s, cone)}"/><path class="b" d="${washOf(s, bulb)}"/></svg>`
	);
}

function washOf(s: Sheet, poly: P[]): string {
	const before = s.wash.length;
	dab(s, poly, YELLOW);
	const added = s.wash.slice(before);
	s.wash = s.wash.slice(0, before);
	return /d="([^"]*)"/.exec(added)?.[1] ?? '';
}

// Steam from the spout while it boils, two puffs to cycle. 24 x 30 over the spout at (78, 72).
function steam(): string {
	const s = sheet(24801);
	for (const [x, lean] of [[8, 1], [15, -1], [11, 0.6]] as P[]) draw(s, Array.from({ length: 12 }, (_, i): P => [x + Math.sin(i * 0.8 + x) * 2.2 * lean, 28 - i * 2.3]), 1);
	return finish(s, '0 0 24 30', []);
}

// The dial lit from behind, and the sound coming out of the speaker.
function dial(): string {
	const s = sheet(24901);
	const window: P[] = roundRect(198.6, 117.6, 218.4, 126.4, 1.4);
	dab(s, window, YELLOW);
	const marks = onAccent(s, () => {
		for (let i = 0; i <= 8; i++) draw(s, [[200.4 + i * 2.25, 118.4], [200.4 + i * 2.25, i % 2 ? 120 : 121.2]], 0.45);
		draw(s, [[204, 117.6], [204, 126.4]], 0.9);
	});
	return finish(s, VIEW, [window], marks);
}

function waves(): string {
	const s = sheet(25001);
	for (const r of [4, 8, 12]) draw(s, arc(0, 16, r, r * 1.1, -50, 50, 8), 0.9);
	return finish(s, '0 0 16 32', []);
}

// The fairy lights lit: each bulb filled warm with a few short rays.
function lit(): string {
	const s = sheet(25101);
	for (const bulb of BULBS) dab(s, bulbShape(bulb), YELLOW);
	const marks = onAccent(s, () => {
		for (const bulb of BULBS) loop(s, bulbShape(bulb), 0.7);
	});
	for (const [x, y] of BULBS)
		for (const a of [30, 90, 150]) {
			const t = (a * Math.PI) / 180;
			draw(s, [[x + Math.cos(t) * 4.4, y + 3.4 + Math.sin(t) * 5], [x + Math.cos(t) * 6.4, y + 3.4 + Math.sin(t) * 7]], 0.5);
		}
	return finish(s, VIEW, BULBS.map(bulbShape), marks);
}

// Tea in her mug, with steam.
function tea(): string {
	const s = sheet(25201);
	const surface = ellipse(73.5, 133, 5.6, 1.4, 12);
	dab(s, surface, '#b5703f');
	const marks = onAccent(s, () => loop(s, surface, 0.6));
	return finish(s, VIEW, [surface], marks);
}

function teaSteam(): string {
	const s = sheet(25211);
	for (const x of [71, 76]) draw(s, Array.from({ length: 8 }, (_, i): P => [x + Math.sin(i * 0.9 + x) * 1.6, 130 - i * 2]), 0.8);
	return finish(s, VIEW, []);
}

write('elements-label2-wall', wall());
write('elements-label2-desk', stack(VIEW, [desk()]));
write('elements-label2-toggle', lampSwitch());
write('elements-label2-rocker', kettleSwitch());
write('elements-label2-knob', radioSwitch());
write('elements-label2-plug', lightsSwitch());
write('elements-label2-note1', note(25301, YELLOW, 0.6));
write('elements-label2-note2', note(25311, PINK, -0.5));
write('elements-label2-note3', note(25321, SKYNOTE, 0.4));
write('elements-label2-note4', note(25331, MINT, -0.6));
write('elements-label2-glow', glow());
write('elements-label2-steam', steam());
write('elements-label2-dial', dial());
write('elements-label2-waves', waves());
write('elements-label2-lit', lit());
write('elements-label2-tea', tea());
write('elements-label2-teaup', teaSteam());
