// The Components "put your own elements inside a component" take 3: the Switch account photo app again, now a feed. The window and each post's card as outlines that stretch, the top bar, the like heart (empty and filled), a poll bar and its fill, Robin's lake photo, a four-frame clip of Biscuit pushing a mug off the table, its play badge, and the three accounts' photos copied from the Switch account take.
import { readFileSync } from 'node:fs';
import { PINK, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, finish, onAccent } from './computed-chain-kit.ts';

const GINGER = '#f0b26a';
const CREAM = '#fbf6ea';
const PREFIX = 'components-children4-';

const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);
const turn = (pts: P[], [cx, cy]: P, degrees: number): P[] => {
	const a = (degrees * Math.PI) / 180;
	return pts.map(([x, y]): P => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
};

// An outline to stretch with border-image: 40 x 40, corners inside the 10-unit slice.
function outline(seed: number, radius: number, width: number): string {
	const s = sheet(seed);
	const edge = roundRect(1.5, 1.5, 38.5, 38.5, radius);
	loop(s, edge, width);
	return finish(s, '0 0 40 40', [edge]);
}

// The top bar, 240 x 22: the menu, the divider under it and the search glass; the signed-in photo sits at its right.
function bar(): string {
	const s = sheet(9401);
	for (const y of [7, 11, 15]) draw(s, [[13, y], [24, y]], 1.1);
	loop(s, ellipse(190, 10, 5, 5, 16), 1);
	draw(s, [[193.6, 13.6], [197.5, 17.5]], 1.2);
	draw(s, [[1, 21.2], [239, 21.6]], 1.1);
	return finish(s, '0 0 240 22', []);
}

// The like heart, two 40 x 40 cells: empty, then filled red.
function heart(): string {
	const s = sheet(9411);
	const shape = (ox: number): P[] => [...arc(ox + 13.5, 15, 7.5, 7.5, 150, 330, 12), ...arc(ox + 26.5, 15, 7.5, 7.5, 210, 390, 12), [ox + 20, 33]];
	loop(s, shape(0), 1.6);
	tint(s, shape(40), RED);
	const marks = onAccent(s, () => {
		loop(s, shape(40), 1.6);
		shade(s, [[48, 12], [54, 9], [58, 14], [54, 22], [48, 20]], 0.6, 1.8);
	});
	return finish(s, '0 0 80 40', [], marks);
}

// A poll bar's outline to stretch (60 x 16) and the brush stroke that fills it as far as its share.
function vote(): string {
	const s = sheet(9421);
	const edge = roundRect(1, 1, 59, 15, 5);
	loop(s, edge, 1);
	return finish(s, '0 0 60 16', []);
}

function voteFill(): string {
	const s = sheet(9431);
	dab(s, [[1, 2], [99, 1.5], [99, 14.5], [1, 14]], BLUE);
	return finish(s, '0 0 100 16', []).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// Robin's photo, 204 x 85: a lake under two hills, the sun, a pine on the shore, the same view as the Switch account take.
function lake(): string {
	const s = sheet(9441);
	const frame = roundRect(1, 1, 203, 84, 3);
	loop(s, frame, 1.1);
	draw(s, [[2, 54], [36, 22], [60, 40], [96, 10], [138, 46], [166, 32], [202, 54]], 1.2);
	shade(s, [[96, 10], [138, 46], [166, 32], [202, 54], [60, 54], [76, 28]], -0.9, 2.4);
	loop(s, ellipse(176, 20, 8, 8, 20), 1);
	for (const x of [14, 46, 104, 160, 186]) draw(s, [[x, 64 + (x % 3)], [x + 16, 64 + (x % 3)]], 0.7);
	for (const x of [30, 120, 142]) draw(s, [[x, 74], [x + 12, 74]], 0.6);
	draw(s, [[2, 57], [202, 57.4]], 0.9);
	draw(s, [[24, 55], [24, 34]], 1);
	draw(s, [[16, 50], [24, 30], [32, 50], [16, 50]], 1);
	draw(s, [[18, 42], [24, 30], [30, 42]], 0.8);
	return finish(s, '0 0 204 85', [frame]);
}

// Biscuit sitting on a table, facing the reader, eyes on `look` (-1 left, 0 ahead, 1 right).
function cat(s: Sheet, look: number, reach: number): string {
	const body: P[] = [...arc(70, 64, 25, 22, 180, 360, 20), [96, 76], [44, 76]];
	const head: P[] = [...arc(70, 36, 19, 16, -10, 190, 20), [51, 30], [53, 14], [62, 23], [70, 21], [78, 23], [87, 14], [89, 30]];
	const paw: P[] = reach ? [[88, 66], [94 + reach * 0.5, 64], [96 + reach, 65], [97 + reach, 70], [92 + reach * 0.5, 71], [87, 72]] : ellipse(82, 74, 6, 3, 12);
	tint(s, body, GINGER);
	tint(s, head, GINGER);
	tint(s, paw, GINGER);
	tint(s, arc(70, 44, 10, 8, 0, 180, 10), CREAM);
	for (const ear of [[[55, 18], [56, 25], [61, 24]], [[85, 18], [84, 25], [79, 24]]] as P[][]) tint(s, ear, PINK);
	return onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, head, 1.4);
		loop(s, paw, 1.1);
		for (const x of [62, 78]) {
			loop(s, ellipse(x, 34, 3.6, 3.4, 12), 0.9);
			draw(s, [[x + look * 1.4, 31.6], [x + look * 1.4, 36.4]], 1.6);
		}
		draw(s, [[68, 40], [72, 40], [70, 42.4], [68, 40]], 0.8);
		draw(s, [[70, 42.4], [70, 44], [67, 46]], 0.8);
		draw(s, [[70, 44], [73, 46]], 0.8);
		for (const side of [-1, 1]) for (const dy of [-1.5, 1.5]) draw(s, [[70 + side * 6, 42 + dy * 0.4], [70 + side * 20, 40 + dy * 1.6]], 0.5);
		for (const x of [64, 70, 76]) draw(s, [[x, 22], [x + 0.4, 27]], 0.9);
		draw(s, [[60, 58], [62, 74]], 0.9);
		shade(s, [[82, 50], [94, 60], [95, 74], [84, 74]], -0.9, 2.4);
	});
}

// The mug, 18 wide, its foot at `at`, tipped by `tilt` degrees about that foot.
function mug(s: Sheet, at: P, tilt: number): string {
	const [x, y] = at;
	const body = turn([[x - 9, y - 20], [x + 9, y - 20], [x + 8, y], [x - 8, y]], at, tilt);
	const handle = turn(arc(x + 9, y - 11, 6, 6, -80, 80, 10), at, tilt);
	tint(s, body, BLUE);
	draw(s, handle, 1.2);
	return onAccent(s, () => {
		loop(s, body, 1.2);
		draw(s, turn([[x - 9, y - 20], [x, y - 18.6], [x + 9, y - 20]], at, tilt), 0.8);
	});
}

// The clip, four frames of 204 x 85 in a row.
function clip(): string {
	const s = sheet(9451);
	const paper: P[][] = [];
	let marks = '';
	const frames: [look: number, reach: number, mugAt: P | null, tilt: number][] = [
		[1, 0, [124, 76], 0],
		[1, 28, [124, 76], 0],
		[1, 30, [158, 79], 38],
		[0, 0, null, 0],
	];
	frames.forEach(([look, reach, mugAt, tilt], i) => {
		const ox = i * 204;
		const frame = roundRect(ox + 1, 1, ox + 203, 84, 3);
		paper.push(frame);
		loop(s, frame, 1.1);
		draw(s, [[ox + 2, 76], [ox + 150, 76.4]], 1.3);
		draw(s, [[ox + 150, 76.4], [ox + 150, 84]], 1.1);
		shade(s, [[ox + 4, 78], [ox + 148, 78], [ox + 148, 83], [ox + 4, 83]], -0.9, 3);
		draw(s, [[ox + 150, 34], [ox + 150, 8], [ox + 180, 8], [ox + 180, 34], [ox + 150, 34]], 0.9);
		draw(s, [[ox + 165, 8], [ox + 165, 34]], 0.7);
		draw(s, [[ox + 150, 21], [ox + 180, 21]], 0.7);
		draw(s, [[ox + 32, 74], [ox + 16, 72], [ox + 10, 62], [ox + 14, 56]], 1.3);
		const c = sheet(9491 + i * 40);
		const sat = cat(c, look, reach);
		marks += `<g transform="translate(${ox - 14} 0)">${c.wash}${sat}</g>`;
		if (mugAt) marks += mug(s, [ox + mugAt[0], mugAt[1]], tilt);
		if (i === 3) for (const [dx, dy, a] of [[0, 0, 20], [8, -3, -30], [16, 1, 60]] as [number, number, number][]) draw(s, turn([[ox + 160 + dx, 82 + dy], [ox + 165 + dx, 82 + dy]], [ox + 162 + dx, 82 + dy], a), 1.2);
	});
	return finish(s, '0 0 816 85', paper, marks);
}

// The play badge, 40 x 40.
function play(): string {
	const s = sheet(9461);
	const ring = ellipse(20, 20, 17, 17, 28);
	loop(s, ring, 1.5);
	const arrow: P[] = [[15, 11], [29, 20], [15, 29]];
	s.ink += pathOf(arrow, true);
	return finish(s, '0 0 40 40', [ring]).replace('<path class="p"', '<path class="p" opacity=".72"');
}

write(PREFIX + 'window', outline(9471, 7, 1.5));
write(PREFIX + 'card', outline(9481, 5, 1.2));
write(PREFIX + 'bar', bar());
write(PREFIX + 'heart', heart());
write(PREFIX + 'vote', vote());
write(PREFIX + 'fill', voteFill());
write(PREFIX + 'lake', lake());
write(PREFIX + 'clip', clip());
write(PREFIX + 'play', play());

const live3 = new URL('../../public/examples/ink/', import.meta.url);
for (const name of ['robin', 'mo', 'biscuit']) write(PREFIX + name, readFileSync(new URL(`components-live3-${name}.svg`, live3), 'utf8'));
