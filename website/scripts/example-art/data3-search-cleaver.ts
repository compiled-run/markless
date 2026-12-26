// A game's inspect screen for one huge cleaver of a greatsword, for Page data "a search can live in the address": the dark menu, the blade's two faces, its spine and edge seen side-on, the hilt side-on, and three runes.
// Run from website/: node --experimental-strip-types scripts/example-art/data3-search-cleaver.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

// The menu is dark in both themes, so its lines are chalk.
const CHALK = '#ebe2cc';
const NIGHT = '#17161c';
const STEEL = '#434856';
const BEVEL = '#636b7c';
const RUST = '#b5382f';
const IRON = '#34363e';
const BRASS = '#c9a34e';
const LEATHER = '#7a4a2e';

function chalk(s: Sheet, box: string, under = ''): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${under}${s.wash}` +
		`<path fill="none" stroke="${CHALK}" stroke-width=".7" stroke-linecap="round" opacity=".45" d="${s.hatch}"/>` +
		`<path fill="${CHALK}" d="${s.ink}"/></svg>`
	);
}

const solid = (pts: P[], fill: string) => `<path fill="${fill}" d="M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z"/>`;

// The blade on a face 100 x 300: spine at x 16, the chipped edge at x 87, a cleaver's hole near the tip.
const SPINE = 16;
const EDGE = 87;
const TOP = 12;
const GUARD = 198;
function edgeLine(): P[] {
	const rnd = seeded(41);
	const pts: P[] = [[EDGE - 14, TOP], [EDGE, TOP + 20]];
	for (let y = TOP + 22; y < GUARD - 4; y += 7 + rnd() * 6) {
		const chip = rnd() < 0.4;
		pts.push([EDGE - (chip ? 4 + rnd() * 4 : rnd() * 1.5), y]);
		if (chip) pts.push([EDGE - rnd() * 1, y + 3]);
	}
	pts.push([EDGE - 1, GUARD]);
	return pts;
}
const EDGE_LINE = edgeLine();
const BLADE: P[] = [[SPINE, TOP], ...EDGE_LINE, [SPINE, GUARD]];
const BEVEL_LINE: P[] = EDGE_LINE.map(([x, y], k) => [Math.max(SPINE + 4, x - 16 - (k % 2) * 0.6), y]);
export const RUNES = [80, 118, 156];

function hilt(s: Sheet) {
	const guard = roundRect(4, GUARD, 96, GUARD + 13, 3);
	dab(s, guard, IRON);
	loop(s, guard, 1.4);
	for (const x of [10, 90]) {
		dab(s, ellipse(x, GUARD + 6.5, 2.4, 2.4, 10), BRASS);
		loop(s, ellipse(x, GUARD + 6.5, 2.4, 2.4, 10), 0.8);
	}
	draw(s, [[30, GUARD + 3], [70, GUARD + 3]], 0.6);
	const grip = roundRect(44, GUARD + 13, 56, 270, 2);
	dab(s, grip, LEATHER);
	loop(s, grip, 1.3);
	for (let y = GUARD + 17; y < 268; y += 6) draw(s, [[44.5, y + 3], [55.5, y]], 0.7);
	const pommel = ellipse(50, 278, 9, 8, 24);
	dab(s, pommel, IRON);
	loop(s, pommel, 1.4);
	dab(s, ellipse(50, 278, 3.5, 3, 12), RUST);
	loop(s, ellipse(50, 278, 3.5, 3, 12), 0.8);
}

function face(runes: boolean): string {
	const s = sheet(runes ? 61001 : 62001);
	dab(s, BLADE, STEEL);
	dab(s, [...BEVEL_LINE, ...EDGE_LINE.slice().reverse()], BEVEL);
	const rust: P[] = [...EDGE_LINE.map(([x, y]) => [x - 9, y] as P), ...EDGE_LINE.slice().reverse()];
	dab(s, rust, RUST);
	loop(s, BLADE, 1.6);
	draw(s, BEVEL_LINE, 0.8);
	// The hole a cleaver hangs by.
	const hole = ellipse(SPINE + 11, TOP + 15, 5.5, 5.5, 18);
	loop(s, hole, 1.2);
	// The fuller, the groove down the middle.
	draw(s, [[43, 44], [43, 182]], 0.9);
	draw(s, [[57, 44], [57, 182]], 0.9);
	draw(s, arc(50, 44, 7, 4, 180, 360, 6), 0.9);
	draw(s, arc(50, 182, 7, 4, 0, 180, 6), 0.9);
	shade(s, [[SPINE + 2, 36], [SPINE + 12, 36], [SPINE + 12, GUARD - 4], [SPINE + 2, GUARD - 4]], -0.6, 3);
	if (runes) for (const y of RUNES) loop(s, ellipse(50, y, 6, 8, 14), 0.7);
	else {
		// Old damage on the back: a crack and the smith's mark.
		draw(s, [[SPINE + 2, 120], [28, 126], [25, 134], [34, 140]], 0.8);
		draw(s, [[45, 100], [49, 96], [53, 100], [49, 104], [45, 100]], 0.9);
		dot(s, 49, 100, 0.9);
	}
	hilt(s);
	return chalk(s, '0 0 100 300', solid(BLADE, NIGHT));
}

// The blade side-on, as thick as it is: the spine strip and the edge strip, each 10 x 300.
function strip(edge: boolean): string {
	const s = sheet(edge ? 63001 : 64001);
	const top = edge ? TOP + 16 : TOP;
	const body = roundRect(edge ? 3.5 : 1, top, edge ? 6.5 : 9, GUARD, 0.6);
	dab(s, body, edge ? RUST : BEVEL);
	loop(s, body, 1.1);
	if (!edge) draw(s, [[5, top + 4], [5, GUARD - 4]], 0.5);
	return chalk(s, '0 0 10 300');
}

// The hilt side-on: the guard is a narrow block from here, the grip and pommel the same as from the front.
function side(): string {
	const s = sheet(65001);
	const guard = roundRect(42, GUARD, 58, GUARD + 13, 2.5);
	dab(s, guard, IRON);
	loop(s, guard, 1.4);
	const grip = roundRect(44, GUARD + 13, 56, 270, 2);
	dab(s, grip, LEATHER);
	loop(s, grip, 1.3);
	for (let y = GUARD + 17; y < 268; y += 6) draw(s, [[44.5, y], [55.5, y + 3]], 0.7);
	const pommel = ellipse(50, 278, 9, 8, 24);
	dab(s, pommel, IRON);
	loop(s, pommel, 1.4);
	return chalk(s, '0 0 100 300');
}

// The three rune marks, a sheet of three 40 x 40: ember, frost, storm.
function runes(): string {
	const s = sheet(66001);
	const ember = (cx: number) => {
		draw(s, [[cx, 30], [cx, 10]], 2.2);
		draw(s, [[cx, 18], [cx - 8, 10]], 2.2);
		draw(s, [[cx, 18], [cx + 8, 10]], 2.2);
		draw(s, [[cx - 6, 30], [cx + 6, 30]], 2.2);
	};
	const frost = (cx: number) => {
		for (const deg of [90, 30, 150]) {
			const a = (deg * Math.PI) / 180;
			draw(s, [[cx - Math.cos(a) * 11, 20 - Math.sin(a) * 11], [cx + Math.cos(a) * 11, 20 + Math.sin(a) * 11]], 2.2);
		}
	};
	const storm = (cx: number) => draw(s, [[cx + 4, 8], [cx - 5, 21], [cx + 4, 20], [cx - 4, 33]], 2.4);
	ember(20);
	frost(60);
	storm(100);
	return chalk(s, '0 0 120 40');
}

// The menu: a dark screen with corner brackets and a lit ring on the floor for the blade to float over.
function menu(): string {
	const s = sheet(67001);
	const rnd = seeded(671);
	for (let k = 0; k < 40; k++) {
		const [x, y] = [8 + rnd() * 184, 8 + rnd() * 284];
		dot(s, x, y, 0.3 + rnd() * 0.4);
	}
	for (const [x, y, dx, dy] of [[8, 8, 1, 1], [192, 8, -1, 1], [8, 292, 1, -1], [192, 292, -1, -1]] as const) {
		draw(s, [[x, y + dy * 14], [x, y], [x + dx * 14, y]], 1.4);
	}
	const ring = ellipse(100, 250, 52, 11, 48);
	loop(s, ring, 1.2);
	loop(s, ellipse(100, 250, 40, 8, 40), 0.7);
	for (let k = 0; k < 12; k++) {
		const deg = k * 30;
		const a = (deg * Math.PI) / 180;
		draw(s, [[100 + Math.cos(a) * 42, 250 + Math.sin(a) * 8.6], [100 + Math.cos(a) * 50, 250 + Math.sin(a) * 10.6]], 0.6);
	}
	for (let k = -4; k <= 4; k++) draw(s, [[100 + k * 10, 232], [100 + k * 24, 284]], 0.35);
	const glow = `<defs><radialGradient id="g" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#2a2833"/><stop offset="1" stop-color="${NIGHT}"/></radialGradient></defs>`;
	const screen = roundRect(1, 1, 199, 299, 10);
	return chalk(s, '0 0 200 300', glow + `<path fill="url(#g)" d="M${screen.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z"/>`);
}

write('data3-cl-front', face(true));
write('data3-cl-back', face(false));
write('data3-cl-spine', strip(false));
write('data3-cl-edge', strip(true));
write('data3-cl-side', side());
write('data3-cl-runes', runes());
write('data3-cl-menu', menu());
