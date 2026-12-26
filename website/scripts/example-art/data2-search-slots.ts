// The fruit machine, for Page data "a search can live in the address": the cabinet, the reel strip, the glass over the reels, the lever and the coins of a jackpot.
// Run from website/: node --experimental-strip-types scripts/example-art/data2-search-slots.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const RED = '#ec7f72';
const DEEP = '#c9564d';
const CREAM = '#fff6e2';
const CHROME = '#cfd4da';
const GOLD = '#f2c14e';
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const at = (pts: P[], dx: number, dy = 0, k = 1): P[] => pts.map(([x, y]) => [dx + x * k, dy + y * k] as P);
const solid = (s: Sheet, pts: P[]) => void (s.ink += pathOf(jitter(pts, s.seed++, 0.2), true));
// Small parts take an exact fill: a wash's spread is as wide as they are.
const fill = (s: Sheet, pts: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`);

// A seven, 10 x 14 at the origin, filled.
const SEVEN: P[] = [[0, 0], [10, 0], [10, 3], [5.2, 14], [1.6, 14], [6.4, 3.2], [0, 3.2]];

// The cabinet, 106 x 140: lights, the dark window the reels sit in, the pay plate, the tray, the base and the lever's hub.
function cabinet(): string {
	const s = sheet(9101);
	const top = roundRect(8, 3, 92, 26, 9);
	const body = roundRect(4, 20, 96, 118, 4);
	const base = roundRect(2, 116, 98, 134, 3);
	const hub = ellipse(99.5, 62, 5.5, 5.5, 24);
	const marks = onAccent(s, () => {
		dab(s, body, RED);
		dab(s, top, CREAM);
		dab(s, base, DEEP);
		loop(s, body, 1.6);
		loop(s, top, 1.5);
		loop(s, base, 1.5);
		shade(s, box(5.5, 21.5, 11, 116), -0.9, 2.6);
		shade(s, box(4, 118.5, 98, 133), -0.9, 3.2);
		// Bulbs round the top, and a star in the middle.
		for (let k = 0; k < 9; k++) {
			const [x, y] = [14 + k * 9, 8];
			fill(s, ellipse(x, y, 2, 2, 12), YELLOW);
			loop(s, ellipse(x, y, 2, 2, 12), 0.6);
		}
		const star: P[] = Array.from({ length: 10 }, (_, k) => {
			const a = -Math.PI / 2 + (k * Math.PI) / 5;
			const r = k % 2 ? 2.8 : 6.2;
			return [50 + Math.cos(a) * r, 18 + Math.sin(a) * r] as P;
		});
		fill(s, star, YELLOW);
		loop(s, star, 0.9);
		// The window's dark well behind the reels.
		solid(s, roundRect(13, 33, 87, 73, 3));
		// The pay plate: three sevens pay out.
		const plate = roundRect(22, 78, 78, 93, 2);
		dab(s, plate, CREAM);
		loop(s, plate, 1);
		for (let k = 0; k < 3; k++) {
			const seven = at(SEVEN, 27 + k * 9, 80.5, 0.7);
			fill(s, seven, DEEP);
			loop(s, seven, 0.6);
		}
		draw(s, [[56, 84.5], [61, 84.5]], 0.8);
		draw(s, [[56, 87.5], [61, 87.5]], 0.8);
		for (let k = 0; k < 3; k++) {
			const coin = ellipse(67 + k * 2.2, 89 - k * 2.4, 3.6, 1.4, 16);
			fill(s, coin, GOLD);
			loop(s, coin, 0.6);
		}
		// The coin slot.
		const slot = roundRect(86, 80, 92, 92, 1.5);
		dab(s, slot, CHROME);
		loop(s, slot, 0.9);
		solid(s, box(88.4, 82, 89.6, 90));
		// The tray the coins fall into.
		const tray = roundRect(24, 100, 76, 114, 3);
		dab(s, tray, CHROME);
		loop(s, tray, 1.2);
		solid(s, roundRect(27, 101.5, 73, 109, 2));
		draw(s, [[26, 111.5], [74, 111.5]], 0.6);
		// Feet.
		for (const x of [8, 82]) {
			const foot = roundRect(x, 133, x + 10, 138, 1.5);
			dab(s, foot, CHROME);
			loop(s, foot, 1);
		}
		// The lever's hub on the side.
		dab(s, hub, CHROME);
		loop(s, hub, 1.2);
		loop(s, ellipse(99.5, 62, 2.2, 2.2, 14), 0.7);
		dot(s, 99.5, 62, 0.7);
	});
	return finish(s, '0 0 106 140', [body, top, base, hub], marks);
}

// A cell is 22 x 22, centred at (11, 11 + 22 k).
function cherry(s: Sheet, y: number) {
	draw(s, [[7.5, y + 14], [10, y + 8], [13, y + 4]], 0.8);
	draw(s, [[14.5, y + 15], [14, y + 9], [13, y + 4]], 0.8);
	const leaf: P[] = [[13, y + 4], [16, y + 1.6], [19, y + 3.4], [16, y + 5]];
	dab(s, leaf, '#7cc46a');
	loop(s, leaf, 0.6);
	for (const [x, cy] of [[7.3, y + 15.6], [14.6, y + 16.4]] as const) {
		const ball = ellipse(x, cy, 3.9, 3.7, 20);
		dab(s, ball, '#e4505a');
		loop(s, ball, 0.9);
		draw(s, arc(x - 0.8, cy - 0.6, 2, 2, 200, 260, 4), 0.5);
	}
}

function lemon(s: Sheet, y: number) {
	const fruit: P[] = arc(11, y + 11, 7.6, 5.4, 0, 360, 28).map(([x, py], k) => {
		const tip = k === 0 || k === 14 || k === 28 ? 1.3 : 0;
		return [x + (x > 11 ? tip : -tip), py] as P;
	});
	dab(s, fruit, '#ffe066');
	loop(s, fruit, 0.9);
	for (const [x, py] of [[8, y + 9], [12, y + 13], [14, y + 9]] as const) dot(s, x, py, 0.35);
	draw(s, arc(9, y + 10, 3.5, 2.4, 190, 250, 4), 0.5);
}

function bell(s: Sheet, y: number) {
	const shell: P[] = [[11, y + 3.4], [14.2, y + 5.4], [15.2, y + 10], [16.6, y + 15], [18.4, y + 16.6], [3.6, y + 16.6], [5.4, y + 15], [6.8, y + 10], [7.8, y + 5.4]];
	dab(s, shell, GOLD);
	loop(s, shell, 0.9);
	draw(s, [[5, y + 14.6], [17, y + 14.6]], 0.5);
	dab(s, ellipse(11, y + 18.4, 1.8, 1.6, 12), GOLD);
	loop(s, ellipse(11, y + 18.4, 1.8, 1.6, 12), 0.7);
	loop(s, ellipse(11, y + 2.6, 1.2, 1, 10), 0.6);
	draw(s, [[9, y + 7], [8.4, y + 12]], 0.5);
}

function plum(s: Sheet, y: number) {
	const fruit = ellipse(11, y + 12, 6.6, 6.9, 28);
	dab(s, fruit, '#a77ad9');
	loop(s, fruit, 0.9);
	draw(s, arc(13, y + 12, 3.4, 6, 250, 290, 5), 0.5);
	draw(s, [[11, y + 5.4], [12.4, y + 2.6]], 0.8);
	const leaf: P[] = [[12.4, y + 3.6], [15.6, y + 2], [18, y + 4], [14.6, y + 5.2]];
	dab(s, leaf, '#7cc46a');
	loop(s, leaf, 0.6);
	draw(s, arc(8.4, y + 10, 2, 2.4, 200, 260, 4), 0.5);
}

function seven(s: Sheet, y: number) {
	const glyph = at(SEVEN, 4.6, y + 3, 1.3);
	dab(s, glyph, '#e4505a');
	loop(s, glyph, 1);
	draw(s, [[6.4, y + 5.6], [15.6, y + 5.6]], 0.45);
}

// The reel strip, 22 x 110: cherry, lemon, bell, plum, seven, top to bottom, on paper that repeats.
function strip(): string {
	const s = sheet(9201);
	const paper = box(0, 0, 22, 110);
	const faces = [cherry, lemon, bell, plum, seven];
	let marks = '';
	faces.forEach((face, k) => {
		marks += onAccent(s, () => face(s, k * 22));
	});
	const rnd = seeded(92);
	marks += onAccent(s, () => {
		for (let k = 0; k < 18; k++) dot(s, 1 + rnd() * 20, rnd() * 110, 0.2);
	});
	s.wash = `<path fill="${CREAM}" d="${pathOf(paper, true)}"/>` + s.wash;
	return finish(s, '0 0 22 110', [], marks);
}

// The glass over the reels, 78 x 44 from (11, 31) of the cabinet: a chrome frame, the dividers, a pay line and the curve of the drums.
function glass(): string {
	const s = sheet(9301);
	const outer = roundRect(11.5, 31.5, 88.5, 74.5, 4);
	const inner = roundRect(14.5, 34.5, 85.5, 71.5, 2);
	const marks = onAccent(s, () => {
		for (const bar of [box(11.8, 31.8, 88.2, 34.5), box(11.8, 71.5, 88.2, 74.2), box(11.8, 34.5, 14.5, 71.5), box(85.5, 34.5, 88.2, 71.5)]) dab(s, bar, CHROME);
		loop(s, outer, 1.4);
		loop(s, inner, 1);
		for (const x of [37, 61]) solid(s, box(x, 34.5, x + 2, 71.5));
		for (const [x0, x1] of [[14.5, 37], [39, 61], [63, 85.5]] as const) {
			shade(s, box(x0, 34.5, x1, 39.5), -0.25, 1.5);
			shade(s, box(x0, 66.5, x1, 71.5), 0.25, 1.5);
		}
	});
	const line = onAccent(s, () => {
		for (const [x, d] of [[12, 1], [88, -1]] as const) {
			const tip: P[] = [[x, 50.6], [x + d * 2.4, 53], [x, 55.4]];
			dab(s, tip, '#e4505a');
			loop(s, tip, 0.6);
		}
	});
	const pay = `<path d="${pathOf(jitter([[14.5, 53], [85.5, 53]], 9, 0.15))}" stroke="#e4505a" stroke-width=".7" stroke-dasharray="2 1.4" fill="none"/>`;
	return finish(s, '11 31 78 44', [], marks + line + pay);
}

// The lever's rod, 8 x 40, from the ball down to its collar at the hub.
function rod(): string {
	const s = sheet(9401);
	const bar: P[] = [[2.6, 0], [5.4, 0], [5.6, 37], [2.4, 37]];
	const collar = roundRect(1, 34, 7, 40, 1.4);
	const marks = onAccent(s, () => {
		dab(s, bar, CHROME);
		loop(s, bar, 0.8);
		draw(s, [[3.5, 2], [3.4, 34]], 0.35);
		dab(s, collar, CHROME);
		loop(s, collar, 0.8);
	});
	return finish(s, '0 0 8 40', [], marks);
}

// The lever's ball, 20 x 20.
function knob(): string {
	const s = sheet(9451);
	const ball = ellipse(10, 10, 8.6, 8.6, 36);
	const marks = onAccent(s, () => {
		dab(s, ball, '#e4505a');
		loop(s, ball, 1.3);
		draw(s, arc(10, 10, 5.6, 5.6, 200, 250, 5), 0.8);
		dot(s, 7, 6.6, 0.7);
		shade(s, arc(10, 10, 7.6, 7.6, 20, 160, 12), -0.9, 1.6);
	});
	return finish(s, '0 0 20 20', [], marks);
}

// The jackpot, 48 x 14: a heap of coins.
function coins(): string {
	const s = sheet(9501);
	const rnd = seeded(95);
	let marks = '';
	for (let k = 0; k < 16; k++) {
		const row = k < 7 ? 0 : k < 12 ? 1 : 2;
		const x = 6 + row * 4 + (k - [0, 7, 12][row]!) * 6.2 + rnd() * 1.2;
		const y = 10.5 - row * 3.2 + rnd() * 0.8;
		marks += onAccent(s, () => {
			const coin = ellipse(x, y, 3.6, 1.7, 18);
			dab(s, coin, GOLD);
			loop(s, coin, 0.7);
			draw(s, arc(x, y, 2.2, 0.9, 200, 320, 6), 0.4);
		});
	}
	return finish(s, '0 0 48 14', [], marks);
}

write('data2-slots-cabinet', cabinet());
write('data2-slots-strip', strip());
write('data2-slots-glass', glass());
write('data2-slots-rod', rod());
write('data2-slots-knob', knob());
write('data2-slots-coins', coins());
