// The book you turn over, for Page data "a page loads what its address names": three poster covers, their spines, the back, the page edge, the shelf, the review sticker and the pencil ring that waits for it.
// Run from website/: node --experimental-strip-types scripts/example-art/data2-address-book.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const at = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy] as P);

// A cover is 64 x 96; the title sits over its top third, so each scene keeps that band quiet.
const CW = 64;
const CH = 96;
const COVER = roundRect(1.5, 1.5, CW - 1.5, CH - 1.5, 1.6);

const SKY = { comet: '#7d8ef2', ferry: '#f5976a', keeper: '#b98ae0' } as const;

function grain(s: Sheet, x: number, seed: number) {
	const rnd = seeded(seed);
	for (let k = 0; k < 140; k++) dot(s, x + 3 + rnd() * (CW - 6), 3 + rnd() * (CH - 6), 0.22 + rnd() * 0.18);
}

// A solid silhouette, filled with the ink so it stays dark on the cover in both themes.
const solid = (s: Sheet, pts: P[]) => void (s.ink += pathOf(jitter(pts, s.seed++, 0.25), true));
const place = (pts: P[], x: number, y: number, k = 1): P[] => pts.map(([px, py]) => [x + px * k, y + py * k] as P);

// A girl rides her bike down a hill, racing a comet whose tail fills the sky.
function comet(s: Sheet, x: number) {
	dab(s, at(COVER, x), SKY.comet);
	const tail: P[] = [[x + 16, 50], [x + 30, 40], [x + 46, 31], [x + 62.5, 22], [x + 62.5, 40], [x + 46, 44], [x + 30, 50], [x + 19, 55]];
	dab(s, tail, '#fff4c4');
	loop(s, tail, 0.9);
	for (const [dx, dy] of [[0, 0], [7, 4], [13, -3]] as const) draw(s, [[x + 28 + dx, 47 + dy], [x + 50 + dx, 37 + dy]], 0.6);
	const head = ellipse(x + 16, 53, 5, 5, 20);
	dab(s, head, YELLOW);
	loop(s, head, 1.2);
	for (const [sx, sy] of [[8, 38], [14, 33], [54, 52], [58, 46], [40, 58], [7, 48]] as const) dot(s, x + sx, sy, 0.8);
	const crest = arc(x + 36, 104, 40, 30, 197, 343, 16).map(([px, py]) => [Math.max(x + 1.5, Math.min(x + 62.5, px)), py] as P);
	const hill: P[] = [...crest, [x + 62.5, 94.5], [x + 1.5, 94.5]];
	dab(s, hill, '#86d38f');
	draw(s, crest, 1.3);
	shade(s, at(box(4, 84, 60, 93), x), -0.9, 3);
	// The rider, racing left to right along the crest with her hair flying.
	const [bx, by] = [x + 30, 72];
	for (const wx of [0, 15]) {
		loop(s, ellipse(bx + wx, by, 4.6, 4.6, 18), 1.3);
		dot(s, bx + wx, by, 0.8);
	}
	draw(s, [[bx, by], [bx + 6, by - 7], [bx + 12, by - 7], [bx + 15, by], [bx + 7, by], [bx + 6, by - 7]], 1.2);
	draw(s, [[bx + 12, by - 7], [bx + 13, by - 10], [bx + 15.5, by - 10.5]], 1.2);
	solid(s, place([[0, 0], [3, -8], [6, -11], [8, -10], [7, -7], [4, -2], [2, 1]], bx + 5, by - 7));
	solid(s, ellipse(bx + 12, by - 20, 2.6, 2.6, 12));
	draw(s, [[bx + 10, by - 16], [bx + 14, by - 12], [bx + 15.5, by - 10.5]], 1.4);
	draw(s, [[bx + 6, by - 8], [bx + 9, by - 4], [bx + 7, by]], 1.6);
	draw(s, [[bx + 10.5, by - 21.5], [bx + 6, by - 22], [bx + 2, by - 20], [bx - 1, by - 21]], 1.1);
	draw(s, [[bx + 10.5, by - 20], [bx + 6, by - 19.5], [bx + 1, by - 17]], 0.9);
	for (const ly of [-14, -9, -4]) draw(s, [[bx - 10, by + ly], [bx - 4, by + ly]], 0.7);
}

// A ferry rides the crest of a wave as big as a house, under a low sun.
function ferry(s: Sheet, x: number) {
	dab(s, at(COVER, x), SKY.ferry);
	const sun = ellipse(x + 46, 42, 9, 9, 28);
	dab(s, sun, YELLOW);
	loop(s, sun, 1.1);
	const wave: P[] = [
		[x + 1.5, 94.5], [x + 1.5, 62], [x + 7, 50], [x + 15, 44], [x + 24, 44], [x + 30, 49], [x + 28, 55], [x + 23, 54],
		[x + 23, 60], [x + 31, 68], [x + 43, 71], [x + 55, 69], [x + 62.5, 66], [x + 62.5, 94.5],
	];
	dab(s, wave, '#4fb6ab');
	draw(s, wave.slice(1, 13), 1.4);
	for (const [fx, fy] of [[8, 72], [18, 82], [38, 80], [52, 87], [10, 90]] as const) draw(s, arc(x + fx, fy, 4, 2, 200, 340, 6), 0.8);
	shade(s, at([[4, 62], [14, 52], [22, 58], [26, 92], [4, 92]], x), -0.9, 2.6);
	// The ferry, tipped up on the wave's back: hull, two decks of windows, a funnel with a band.
	const tip = (pts: P[]) => place(pts.map(([px, py]) => [px, py - px * 0.18] as P), x + 31, 69);
	solid(s, tip([[0, -4], [27, -4], [24, 2], [3, 2]]));
	solid(s, tip([[4, -4], [5, -9], [21, -9], [22, -4]]));
	solid(s, tip([[8, -9], [9, -12.5], [17, -12.5], [18, -9]]));
	solid(s, tip([[12, -12.5], [12, -18], [15.5, -18], [15.5, -12.5]]));
	for (const wx of [7, 10, 13, 16, 19]) dab(s, tip(box(wx, -7.5, wx + 1.6, -5.8)), '#fff1c9');
	for (const [gx, gy] of [[14, 30], [22, 35], [55, 28]] as const) draw(s, [[x + gx - 3.5, gy - 1.2], [x + gx, gy + 1], [x + gx + 3.5, gy - 1.2]], 0.9);
}

// A lighthouse keeps its lamp burning while the storm throws the sea at it.
function keeper(s: Sheet, x: number) {
	dab(s, at(COVER, x), SKY.keeper);
	const beam: P[] = [[x + 34, 47], [x + 62.5, 30], [x + 62.5, 52], [x + 34, 50]];
	dab(s, beam, '#fff1c9');
	loop(s, beam, 0.8);
	const back: P[] = [[x + 30, 47], [x + 1.5, 36], [x + 1.5, 52], [x + 30, 50]];
	dab(s, back, '#fff1c9');
	loop(s, back, 0.8);
	for (const [rx, ry] of [[8, 24], [20, 30], [50, 62], [10, 64], [56, 22]] as const) draw(s, [[x + rx, ry], [x + rx - 2, ry + 6]], 0.7);
	const tower: P[] = [[x + 26, 84], [x + 28.5, 52], [x + 35.5, 52], [x + 38, 84]];
	dab(s, tower, '#fbf6ea');
	for (const y of [60, 70, 80]) {
		const t = (y - 52) / 32;
		const w0 = 28.5 - t * 2.5;
		const w1 = 35.5 + t * 2.5;
		dab(s, [[x + w0 - 0.3, y - 4], [x + w1 + 0.3, y - 4], [x + w1 + 0.8, y], [x + w0 - 0.8, y]], '#e0506a');
	}
	loop(s, tower, 1.3);
	solid(s, [[x + 27.5, 52], [x + 36.5, 52], [x + 36.5, 50.5], [x + 27.5, 50.5]]);
	const lamp = box(29, 44.5, 35, 50.5).map(([px, py]) => [x + px, py] as P);
	dab(s, lamp, YELLOW);
	loop(s, lamp, 1.1);
	solid(s, [[x + 28, 44.5], [x + 32, 40.5], [x + 36, 44.5]]);
	const rock: P[] = [[x + 14, 94.5], [x + 18, 86], [x + 26, 82], [x + 40, 82], [x + 48, 87], [x + 52, 94.5]];
	solid(s, rock);
	const sea: P[] = [[x + 1.5, 94.5], [x + 1.5, 84], [x + 8, 80], [x + 14, 84], [x + 12, 88], [x + 18, 94.5]];
	dab(s, sea, '#4fb6ab');
	draw(s, sea.slice(1, 5), 1.1);
	const spray: P[] = [[x + 46, 94.5], [x + 50, 84], [x + 56, 78], [x + 62.5, 80], [x + 62.5, 94.5]];
	dab(s, spray, '#4fb6ab');
	draw(s, spray.slice(0, 4), 1.1);
	for (const [fx, fy] of [[52, 74], [57, 71], [44, 78]] as const) loop(s, ellipse(x + fx, fy, 1.2, 1.2, 8), 0.7);
}

function covers(): string {
	const s = sheet(7101);
	let marks = '';
	for (const [i, paint] of [comet, ferry, keeper].entries()) {
		marks += onAccent(s, () => {
			paint(s, i * CW);
			grain(s, i * CW, 71 + i);
			loop(s, at(COVER, i * CW), 1.4);
		});
	}
	return finish(s, `0 0 ${CW * 3} ${CH}`, [0, 1, 2].map((i) => at(COVER, i * CW)), marks);
}

// A spine is `w` x 96: the cover's colour, a band at the head and the foot, and the publisher's mark. The shelf's spines are 26 wide, the book's own side 14.
const SW = 14;
function spines(w: number): string {
	const s = sheet(7201 + w);
	let marks = '';
	const shape = roundRect(1, 1, w - 1, CH - 1, 1.2);
	for (const [i, colour] of Object.values(SKY).entries()) {
		marks += onAccent(s, () => {
			const spine = at(shape, i * w);
			dab(s, spine, colour);
			loop(s, spine, 1.2);
			for (const y of [7, 9.5, 86.5, 89]) draw(s, [[i * w + 2, y], [i * w + w - 2, y]], 0.7);
			loop(s, ellipse(i * w + w / 2, 81, 2.4, 2.4, 12), 0.7);
			shade(s, at(box(w - 4.5, 12, w - 1.5, 76), i * w), -1.2, 2.2);
		});
	}
	return finish(s, `0 0 ${w * 3} ${CH}`, [0, 1, 2].map((i) => at(shape, i * w)), marks);
}

// The back: plain board, a barcode and a price box at the foot.
function back(): string {
	const s = sheet(7301);
	const marks = onAccent(s, () => {
		dab(s, COVER, '#f6eedb');
		loop(s, COVER, 1.4);
		const code = box(38, 78, 58, 90);
		dab(s, code, '#fffaf0');
		loop(s, code, 0.8);
		const rnd = seeded(73);
		for (let bx = 40; bx < 56.5; bx += 0.9 + rnd() * 0.8) draw(s, [[bx, 80], [bx, 87]], 0.25 + rnd() * 0.5);
		shade(s, box(4, 92, 60, 94), -0.9, 2);
	});
	return finish(s, `0 0 ${CW} ${CH}`, [COVER], marks);
}

// The fore-edge of the pages, 14 x 96, seen when the book turns.
function edge(): string {
	const s = sheet(7401);
	const shape = box(0.5, 1.5, SW - 0.5, CH - 1.5);
	const marks = onAccent(s, () => {
		dab(s, shape, '#fbf6ea');
		loop(s, shape, 0.9);
		for (let ex = 2; ex < SW - 1; ex += 1.6) draw(s, [[ex, 3], [ex, CH - 3]], 0.25);
	});
	return finish(s, `0 0 ${SW} ${CH}`, [shape], marks);
}

// The shelf, 120 x 18: a plank on two brackets.
function shelf(): string {
	const s = sheet(7501);
	const plank = roundRect(1, 1, 119, 7, 1.2);
	const marks = onAccent(s, () => {
		dab(s, plank, '#d8b98d');
		loop(s, plank, 1.4);
		draw(s, [[6, 4], [40, 4.3], [80, 3.8], [112, 4.2]], 0.4);
		for (const bx of [16, 104]) {
			const bracket: P[] = [[bx - 3, 7], [bx + 3, 7], [bx + 3, 9], [bx - 1, 17], [bx - 3, 17]];
			dab(s, bracket, '#9a8f80');
			loop(s, bracket, 1);
		}
	});
	return finish(s, '0 0 120 18', [plank], marks);
}

// The review sticker, 32 x 32: a gold starburst.
function sticker(): string {
	const s = sheet(7601);
	const burst: P[] = Array.from({ length: 36 }, (_, k) => {
		const a = (k / 36) * Math.PI * 2;
		const r = k % 2 ? 13.2 : 15.2;
		return [16 + Math.cos(a) * r, 16 + Math.sin(a) * r] as P;
	});
	const marks = onAccent(s, () => {
		dab(s, burst, YELLOW);
		loop(s, burst, 1.1);
		loop(s, ellipse(16, 16, 11, 11, 28), 0.6);
	});
	return finish(s, '0 0 32 32', [burst], marks);
}

// A pencil ring, 32 x 32, drawn in short dashes where the review sticker will go.
function ring(): string {
	const s = sheet(7701);
	for (let k = 0; k < 12; k++) draw(s, arc(16, 16, 13, 13, k * 30, k * 30 + 18, 4), 1.1);
	return finish(s, '0 0 32 32');
}

write('data2-book-covers', covers());
write('data2-book-spines', spines(26));
write('data2-book-sides', spines(SW));
write('data2-book-back', back());
write('data2-book-edge', edge());
write('data2-book-shelf', shelf());
write('data2-book-sticker', sticker());
write('data2-book-ring', ring());
