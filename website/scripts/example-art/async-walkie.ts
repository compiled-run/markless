// The Async "old answer stays" take with the toy walkie-talkie: inside a blanket fort at night, a child's hand holding a toy walkie-talkie; base's four faces, two speech bubbles, the talk button, the light and the crackle.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const SKIN = '#f6d3b3';

// The fort is 200 x 280: the blanket on top, lights under it, cushions on the floor, the walkie-talkie held up in the middle.
function fort(): string {
	const s = sheet(9101);
	let marks = '';

	// The blanket roof, checked, with its hem sagging in the middle.
	const hem: P[] = Array.from({ length: 21 }, (_, i): P => [i * 10, 20 + Math.sin((i / 20) * Math.PI) * 16 + (i % 2) * 2]);
	const roof: P[] = [[0, 0], [200, 0], ...hem.toReversed()];
	dab(s, roof, GREEN);
	marks += onAccent(s, () => {
		draw(s, hem, 1.8);
		for (const x of [20, 50, 80, 110, 140, 170]) draw(s, [[x, 0], [x + 1, 20 + Math.sin((x / 200) * Math.PI) * 15]], 0.8);
		for (const y of [7, 14]) draw(s, [[0, y], [200, y + 0.5]], 0.8);
		shade(s, [[0, 0], [60, 0], [40, 24], [0, 20]], -0.9, 2.6);
	});

	// The sides of the blanket, hanging to the floor.
	for (const side of [-1, 1]) {
		const x = side < 0 ? 0 : 200;
		const edge: P[] = [[x - side * 2, 20], [x - side * 14, 90], [x - side * 10, 170], [x - side * 14, 238]];
		draw(s, edge, 1.6);
		draw(s, [[x - side * 6, 40], [x - side * 8, 150]], 0.8);
		shade(s, [[x, 20], ...edge, [x, 238]], side * 0.7, 3.4);
	}

	// Fairy lights on a string under the hem.
	const string: P[] = Array.from({ length: 21 }, (_, i): P => [i * 10, 32 + Math.sin((i / 20) * Math.PI) * 14]);
	draw(s, string, 0.9);
	for (let i = 1; i < 10; i++) {
		const [x, y] = string[i * 2] ?? [0, 0];
		const bulb = ellipse(x, y + 6, 2.6, 3.6, 10);
		dab(s, bulb, YELLOW);
		marks += onAccent(s, () => loop(s, bulb, 0.9));
		draw(s, [[x - 1.6, y + 1.5], [x + 1.6, y + 1.5]], 1.2);
	}

	// Cushions, a teddy on the left one and a torch on the right one.
	const left = roundRect(-4, 238, 74, 284, 10);
	const right = roundRect(128, 240, 204, 284, 10);
	dab(s, left, PINK);
	dab(s, right, BLUE);
	const teddy = [ellipse(36, 214, 15, 14, 24), ellipse(36, 194, 12, 11, 22), ellipse(26, 184, 4.5, 4.5, 12), ellipse(46, 184, 4.5, 4.5, 12)];
	for (const part of teddy) dab(s, part, '#d9b48a');
	const torch = roundRect(150, 230, 186, 241, 3);
	dab(s, torch, RED);
	marks += onAccent(s, () => {
		loop(s, left, 1.6);
		loop(s, right, 1.6);
		for (const [x, y] of [[34, 250], [166, 252]] as P[]) draw(s, [[x - 6, y], [x, y + 4], [x + 6, y]], 0.8);
		for (const part of teddy) loop(s, part, 1.4);
		loop(s, ellipse(36, 198, 5, 3.6, 12), 1);
		dot(s, 32, 191, 1.3);
		dot(s, 40, 191, 1.3);
		dot(s, 36, 197, 1.2);
		for (const side of [-1, 1]) loop(s, ellipse(36 + side * 15, 214, 4, 7, 12), 1.1);
		loop(s, torch, 1.3);
		draw(s, [[186, 228], [190, 228], [190, 243], [186, 243]], 1.3);
		draw(s, [[160, 230], [160, 241]], 0.8);
		shade(s, [[44, 206], [50, 216], [44, 226]], -0.9, 1.8);
	});

	// The hand under the walkie-talkie: the sleeve, the fingers round its left side, the thumb on its right.
	const sleeve: P[] = [[60, 262], [140, 262], [146, 284], [54, 284]];
	dab(s, sleeve, BLUE);
	const palm: P[] = [[66, 230], [134, 230], [138, 264], [62, 264]];
	dab(s, palm, SKIN);

	// The walkie-talkie: a chunky toy, yellow, with a stubby antenna on the right.
	const body = roundRect(70, 150, 130, 262, 14);
	dab(s, body, YELLOW);
	const knob = ellipse(121, 126, 6.5, 6.5, 16);
	dab(s, knob, PINK);
	const stub = box(117, 130, 125, 151);
	marks += onAccent(s, () => {
		loop(s, sleeve, 1.6);
		for (const x of [74, 90, 106, 122]) draw(s, [[x, 266], [x + 1, 282]], 0.9);
		loop(s, stub, 1.4);
		loop(s, knob, 1.4);
		loop(s, body, 2.2);
		draw(s, roundRect(75, 155, 125, 257, 10), 0.7);
		for (let i = 0; i < 6; i++) draw(s, [[84, 164 + i * 5], [116, 164 + i * 5]], 1.5);
		loop(s, ellipse(83, 156, 3.4, 3.4, 12), 1);
		loop(s, ellipse(100, 214, 25, 25, 32), 1.2);
		shade(s, [[124, 160], [130, 170], [130, 250], [124, 256]], -0.9, 2);
	});
	const fingers = [0, 1, 2, 3].map((i) => ellipse(70, 216 + i * 11, 7.5, 6, 14));
	const thumb = ellipse(131, 228, 6, 11, 14);
	for (const part of [...fingers, thumb]) dab(s, part, SKIN);
	marks += onAccent(s, () => {
		for (const part of [...fingers, thumb]) loop(s, part, 1.3);
		for (const [i] of fingers.entries()) draw(s, [[65, 213 + i * 11], [68, 211 + i * 11]], 0.7);
	});
	return finish(s, '0 0 200 280', [], marks);
}

// Base's face, four ways, in round frames 84 x 84: glad, tired, cross, asleep.
function sister(): string {
	const rings = sheet(9201);
	const discs = [0, 1, 2, 3].map((i) => ellipse(42 + i * 84, 42, 38, 38, 36));
	for (const disc of discs) loop(rings, disc, 2);
	for (const [x, y, k] of [[300, 16, 1], [312, 8, 1.3]] as const) draw(rings, [[x, y], [x + 6 * k, y], [x, y + 6 * k], [x + 6 * k, y + 6 * k]], 1.3);
	const faces = (
		[
			['dots', 'smile'],
			['lids', 'flat'],
			['angry', 'frown'],
			['lids', 'wobble'],
		] as const
	).map(([eyes, mouth], i) =>
		`<clipPath id="as-sister-${i}"><circle cx="${42 + i * 84}" cy="42" r="37"/></clipPath><g clip-path="url(#as-sister-${i})">` +
			guy({ seed: 9211 + i, hair: 'long', eyes, mouth, top: 'hoodie', bust: true, accent: [PINK, 'cheek'] }).replace('<svg ', `<svg x="${i * 84 - 6}" y="0" width="96" height="96" `) +
			'</g>',
	);
	const ink = finish(rings, '0 0 336 84', discs);
	const cut = ink.lastIndexOf('<path class="h"');
	return ink.slice(0, cut) + faces.join('') + ink.slice(cut);
}

// A speech bubble for a 20-unit nine-slice: `jagged` is a radio voice; the tail points down on the right, or down on the left.
function bubble(jagged: boolean): string {
	const s = sheet(jagged ? 9301 : 9311);
	let edge: P[];
	if (jagged) {
		// Teeth every 10 units, level at every multiple of 10, so the nine slices tile without a seam.
		const tooth = (v: number) => 3.4 * (1 - Math.abs(((v % 10) + 10) % 10 - 5) / 5);
		const run = (from: number, to: number, at: (v: number) => P): P[] =>
			Array.from({ length: Math.abs(to - from) / 2.5 + 1 }, (_, i) => at(from + Math.sign(to - from) * i * 2.5));
		edge = [
			...run(10, 50, (x) => [x, 6 - tooth(x)]),
			...run(10, 40, (y) => [54 + tooth(y), y]),
			...run(50, 20, (x) => [x, 44 + tooth(x)]),
			[16, 44], [8, 58], [12, 44],
			...run(40, 10, (y) => [6 - tooth(y), y]),
		];
	} else {
		// Corners of radius 6 stay inside the 20-unit corner slices; the tail is in the bottom right one.
		edge = [...arc(12, 12, 6, 6, 180, 270, 5), ...arc(48, 12, 6, 6, 270, 360, 5), ...arc(48, 42, 6, 6, 0, 60, 3), [55, 58], [42, 48], ...arc(12, 42, 6, 6, 90, 180, 5)];
	}
	loop(s, edge, 3);
	return finish(s, '0 0 60 60', [edge]);
}

// The red talk button, up and held down, 60 x 60 each.
function talk(): string {
	const s = sheet(9401);
	const up = ellipse(30, 29, 23, 23, 32);
	const down = ellipse(90, 31, 22, 22, 32);
	dab(s, up, RED);
	dab(s, down, RED);
	const marks = onAccent(s, () => {
		loop(s, up, 2);
		draw(s, arc(30, 29, 17, 17, 200, 260, 6), 1.2);
		loop(s, down, 2);
		shade(s, ellipse(90, 31, 19, 19, 24), -0.9, 2.6);
	});
	return finish(s, '0 0 120 60', [], marks);
}

// The light beside the grille: red while talking, green while base is coming through.
function light(): string {
	const s = sheet(9501);
	const red = ellipse(10, 10, 4.5, 4.5, 14);
	const green = ellipse(30, 10, 4.5, 4.5, 14);
	dab(s, red, RED);
	dab(s, green, GREEN);
	const marks = onAccent(s, () => {
		loop(s, red, 1);
		loop(s, green, 1);
	});
	return finish(s, '0 0 40 20', [], marks);
}

// Static: broken zigzags that tile, laid over a voice that is still coming through.
function crackle(): string {
	const s = sheet(9601);
	for (const [y, x0, x1] of [[6, 2, 22], [15, 30, 56], [24, 8, 34]] as const)
		draw(s, Array.from({ length: Math.round((x1 - x0) / 3) + 1 }, (_, i): P => [x0 + i * 3, y + (i % 2 ? -2 : 2)]), 1);
	for (const [x, y] of [[44, 5], [12, 15], [50, 25]] as P[]) dot(s, x, y, 1);
	return svg(s, '0 0 60 30');
}

// Sound going into the grille while the button is held.
function voice(): string {
	const s = sheet(9701);
	for (const r of [6, 11, 16]) draw(s, arc(30, 26, r * 1.4, r, 220, 320, 10), 1.3);
	return svg(s, '0 0 60 30');
}

write('as-walkie-fort', fort());
write('as-walkie-sister', sister());
write('as-walkie-you', bubble(false));
write('as-walkie-base', bubble(true));
write('as-walkie-talk', talk());
write('as-walkie-light', light());
write('as-walkie-crackle', crackle());
write('as-walkie-voice', voice());
