// The Components "your state reaches the component" take 2: a slushie machine (its clear bowl, the flavour lever's slot and three paint dots, three spouts, the drip tray, the counter) and the clear cup each component shows.
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const FLAVOURS = ['#e0475a', '#3f8ee8', '#8fd14f'];
const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

// The bowl's glass, 240 x 230 like the scene: a dome lid on a clear tank.
export const BOWL: P[] = [[36, 24], [164, 24], [160, 80], [40, 80]];
const LID: P[] = [...arc(100, 24, 66, 16, 180, 360, 20)];

// The machine behind everything, 240 x 230.
function machine(): string {
	const s = sheet(9401);
	const body = roundRect(22, 80, 178, 136, 4);
	const tray = box(26, 204, 174, 211);
	const base = box(30, 136, 170, 204);
	const counter = box(0, 212, 240, 230);
	loop(s, body, 1.4);
	draw(s, [[30, 136], [30, 204]], 1.2);
	draw(s, [[170, 136], [170, 204]], 1.2);
	shade(s, [[30, 136], [170, 136], [170, 142], [30, 142]], -0.9, 2);
	// The lever's slot and a dot of each flavour under its three stops.
	loop(s, roundRect(42, 110, 158, 116, 3), 1);
	FLAVOURS.forEach((colour, i) => {
		const spot = ellipse(50 + i * 50, 127, 4, 4, 16);
		tint(s, spot, colour);
		loop(s, spot, 0.9);
	});
	for (const x of [50, 100, 150]) {
		const spout = [[x - 5, 136], [x + 5, 136], [x + 3, 144], [x - 3, 144]] as P[];
		tint(s, spout, '#c9c4ba');
		loop(s, spout, 1);
	}
	loop(s, tray, 1.1);
	for (let x = 34; x < 170; x += 8) draw(s, [[x, 205.5], [x, 209.5]], 0.5);
	for (const x of [164, 170]) dot(s, x, 88, 1.2);
	draw(s, [[0, 212], [240, 212.4]], 1.4);
	draw(s, [[0, 216], [240, 216]], 0.5);
	shade(s, counter, -0.9, 3.4);
	// The bowl's stand.
	loop(s, box(44, 80, 156, 84), 0.8);
	return finish(s, '0 0 240 230', [body, base]);
}

// The bowl's glass, lid and the auger inside it, drawn over the slush.
function bowl(): string {
	const s = sheet(9451);
	loop(s, BOWL, 1.4);
	draw(s, LID, 1.4);
	draw(s, [[34, 24], [166, 24]], 1.1);
	loop(s, roundRect(94, 4, 106, 9, 2), 1);
	draw(s, [[100, 9], [100, 8.5]], 1);
	// The auger: a shaft and its spiral, turning the slush.
	draw(s, [[100, 30], [100, 78]], 1.1);
	for (let y = 32; y < 76; y += 10) draw(s, [...arc(100, y + 4, 34, 4, 180, 360, 10)], 0.8);
	// Glare on the glass.
	draw(s, [[46, 30], [44, 70]], 2.2);
	draw(s, [[52, 30], [51, 46]], 1.2);
	return finish(s, '0 0 240 230', []);
}

// The lever's knob, 24 x 24: a ball on a stem rising from the slot.
function lever(): string {
	const s = sheet(9461);
	const ball = ellipse(12, 7, 6.5, 6.5, 20);
	const stem = box(10.5, 12, 13.5, 23);
	tint(s, stem, '#c9c4ba');
	tint(s, ball, '#8d8880');
	const marks = onAccent(s, () => {
		loop(s, stem, 0.5);
		loop(s, ball, 0.6);
	});
	const shine = '<path fill="#fbf6ea" d="' + pathOf(ellipse(9.6, 4.8, 1.8, 1.3, 10), true) + '"/>';
	return finish(s, '0 0 24 24', [], marks + shine);
}

// The clear cup, 60 x 80, open inside so the slush shows: a domed lid, a straw, ribs near the base.
function cup(): string {
	const s = sheet(9471);
	const body: P[] = [[6, 26], [54, 26], [46, 78], [14, 78]];
	loop(s, body, 1);
	draw(s, [...arc(30, 26, 23, 13, 180, 360, 16)], 0.8);
	draw(s, [[4, 26], [56, 26]], 1.2);
	draw(s, [[38, 0], [34, 22]], 2.4);
	for (const y of [68, 72]) draw(s, [[12.5, y], [47.5, y]].map(([x, yy]): P => [x === 12.5 ? 6 + (yy - 26) * (8 / 52) + 1 : 54 - (yy - 26) * (8 / 52) - 1, yy]), 0.5);
	draw(s, [[11, 32], [15, 70]], 1);
	return finish(s, '0 0 60 80', []);
}

write('components-live3-slushie', machine());
write('components-live3-slushie-bowl', bowl());
write('components-live3-slushie-lever', lever());
write('components-live3-slushie-cup', cup());
