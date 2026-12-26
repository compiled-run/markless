// The Components "your state reaches the component" take 3: a level crossing seen from the road (fields, the road running away, one railway track across it), a barrier's pedestal with its pair of red lamps, its striped arm, and the keeper's control box.
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';

const GREY = '#c9c4ba';
const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

// The road between its verges, 240 x 210: x of its left edge at height y, toward a far point at 120, 40.
const edge = (y: number, side: number): P => [120 + side * ((y - 40) / 130) * 80, y];

function scene(): string {
	const s = sheet(9601);
	draw(s, [[0, 70], [240, 70.6]], 1);
	// Hedges and a far tree along the fields.
	for (let x = 4; x < 236; x += 9) draw(s, [...arc(x + 4, 70, 5, 3.4, 180, 360, 6)], 0.6);
	loop(s, ellipse(196, 56, 10, 9, 18), 0.9);
	draw(s, [[196, 65], [196, 70]], 1);
	shade(s, ellipse(199, 58, 7, 6, 14), -0.9, 2);
	for (const side of [-1, 1]) draw(s, [edge(70, side), edge(210, side)], 1.3);
	// Dashes up the middle of the road.
	for (const [y0, y1] of [[74, 80], [84, 92], [134, 148], [160, 178], [190, 210]] as P[]) draw(s, [[120, y0], [120, y1]], 0.6 + (y0 - 70) / 120);
	// The track: sleepers, then two rails, crossing the road on its boards.
	for (let x = -4; x < 246; x += 10) draw(s, [[x + 2, 131], [x, 114.5]].map(([px, py]): P => [px + (py - 114) * 0.05, py]), 1.6);
	for (const y of [116, 128]) {
		draw(s, [[0, y], [240, y + 0.3]], 1.4);
		draw(s, [[0, y + 2.2], [240, y + 2.5]], 0.6);
	}
	for (const y of [113.5, 133]) draw(s, [edge(y, -1), edge(y, 1)], 0.7);
	// Grass on the verges.
	for (const [x, y] of [[10, 182], [30, 196], [52, 150], [196, 156], [214, 186], [230, 200], [8, 92], [228, 94], [60, 90], [186, 88]] as P[])
		for (const dx of [-2, 0, 2]) draw(s, [[x + dx, y], [x + dx * 1.6, y - 4]], 0.5);
	return finish(s, '0 0 240 210', []);
}

// One barrier's pedestal and lamps, 40 x 80, feet on y 80; the arm turns at 22, 60, clear of the lamps when up.
function post(): string {
	const s = sheet(9651);
	const pedestal = roundRect(8, 56, 26, 80, 2);
	const pole = box(7, 26, 10, 80);
	const board = roundRect(0, 12, 17, 28, 7);
	tint(s, pole, GREY);
	tint(s, pedestal, GREY);
	tint(s, board, '#2d2a24');
	const marks = onAccent(s, () => {
		loop(s, pedestal, 1);
		loop(s, pole, 0.8);
		loop(s, board, 0.9);
		draw(s, [[10, 64], [24, 64]], 0.5);
		loop(s, ellipse(22, 60, 2.4, 2.4, 12), 0.8);
		shade(s, box(19, 56, 26, 80), -0.9, 1.6);
	});
	// Two lamps, unlit, on the black board, each with a hood.
	let lamps = '';
	for (const x of [4.5, 12.5]) {
		const lamp = ellipse(x, 20, 3.2, 3.2, 16);
		lamps += `<path fill="#6b2a24" d="${pathOf(lamp, true)}"/>`;
		lamps += `<path fill="none" stroke="${GREY}" stroke-width=".8" d="${pathOf(arc(x, 20, 3.9, 3.9, 190, 350, 8))}"/>`;
	}
	return finish(s, '0 0 40 80', [pedestal], marks + lamps);
}

// The arm, 88 x 6, red and white bands, from the pivot at its left end out to its tip.
function arm(): string {
	const s = sheet(9671);
	const bar = roundRect(0, 0.6, 87, 5.4, 2);
	let marks = '';
	tint(s, bar, '#fbf6ea');
	for (let x = 4; x < 86; x += 16) tint(s, box(x, 0.6, Math.min(86, x + 8), 5.4), RED);
	marks += onAccent(s, () => {
		loop(s, bar, 0.7);
		for (const x of [36, 72]) dot(s, x, 3, 0.9);
	});
	return finish(s, '0 0 88 6', [bar], marks);
}

// The keeper's control box, 48 x 38, for its one push button.
function panel(): string {
	const s = sheet(9681);
	const front = roundRect(2, 4, 46, 36, 3);
	tint(s, front, GREY);
	const marks = onAccent(s, () => {
		loop(s, front, 1.1);
		draw(s, [[0, 4.5], [48, 3.6]], 1.4);
		for (const [x, y] of [[6, 8], [42, 8], [6, 32], [42, 32]] as P[]) dot(s, x, y, 0.7);
	});
	return finish(s, '0 0 48 38', [front], marks);
}

write('components-live3-crossing', scene());
write('components-live3-crossing-post', post());
write('components-live3-crossing-arm', arm());
write('components-live3-crossing-panel', panel());
