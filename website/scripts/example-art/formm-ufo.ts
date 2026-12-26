// The flying-saucer take for the API routes form round: a farm at night, the saucer with a little pilot under its dome, its beam, the four things in the field, and the hold inside the ship.
// Run from website/: node --experimental-strip-types scripts/example-art/formm-ufo.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, part } from './shared-kit.ts';
import { capsule, fill } from './shared-god-kit.ts';

const NIGHT = '#bdb8e3';
const MOON = '#fff1b8';
const GRASS = '#a8d39a';
const FIELD = '#c6e2a8';
const RED = '#e8796b';
const BARN = '#d98a7a';
const YELLOW = '#ffd84d';
const PINK = '#f4a9c3';
const STEEL = '#c3ccd4';
const GLASS = '#cfe4ef';
const ALIEN = '#9fd8a4';
const WHITE = '#fbf8f0';
const CREAM = '#f6f1e4';
const STRAW = '#f0d9a0';
const PLAID = '#8fb8de';
const SACK = '#d9b98a';
const DARK = '#3d3a36';
const MUZZLE = '#f2b8b0';
const BEAM = '#e9f7c4';

const blob = (s: Sheet, pts: P[], colour: string, w = 1) => {
	fill(s, pts, colour);
	loop(s, pts, w);
};
const star = (cx: number, cy: number, r: number): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = ((i * 36 - 90) * Math.PI) / 180;
		const k = i % 2 ? r * 0.45 : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});
const hill = (x0: number, x1: number, top: number, base: number): P[] => [
	...Array.from({ length: 21 }, (_, i) => {
		const x = x0 + ((x1 - x0) * i) / 20;
		return [x, base - (base - top) * Math.sin((Math.PI * i) / 20)] as P;
	}),
	[x1, 274],
	[x0, 274],
];

// The farm, 240 x 360: night sky, moon, stars, the barn and fence on the hill, and the field the things stand in (ground at y 330).
{
	const s = sheet(72001);
	const marks = part(s, () => {
		blob(s, box(-2, -2, 242, 362), NIGHT, 1);
		blob(s, ellipse(196, 34, 14, 14, 30), MOON, 1);
		for (const [x, y] of [[198, 28], [190, 38], [203, 40]] as P[]) loop(s, ellipse(x, y, 2, 1.6, 10), 0.5);
		for (const [x, y, r] of [[22, 20, 3], [64, 46, 2.4], [112, 14, 2.6], [150, 60, 2], [226, 84, 2.4], [34, 104, 2], [90, 128, 2.6], [170, 120, 2], [214, 160, 2.6], [16, 180, 2.4], [128, 176, 2]] as [number, number, number][])
			blob(s, star(x, y, r), MOON, 0.5);
		// The far hill's ridge shows only where it rises above the near one.
		const near = hill(-10, 150, 220, 252);
		const far = hill(90, 260, 210, 250);
		const nearY = (x: number) => (x < -10 || x > 150 ? 999 : 252 - 32 * Math.sin((Math.PI * (x + 10)) / 160));
		fill(s, far, GRASS);
		draw(s, far.slice(0, 21).filter(([x, y]) => y < nearY(x) - 0.5), 1);
		fill(s, near, GRASS);
		draw(s, near.slice(0, 21), 1);
		// The barn on the far hill.
		blob(s, [[176, 222], [176, 200], [190, 188], [204, 200], [204, 222]], BARN, 1);
		blob(s, box(184, 206, 196, 222), WHITE, 0.8);
		draw(s, [[184, 206], [196, 222]], 0.5);
		draw(s, [[196, 206], [184, 222]], 0.5);
		// The fence along the field.
		for (let x = 4; x < 240; x += 22) blob(s, box(x, 252, x + 3, 272), STRAW, 0.7);
		for (const y of [257, 266]) draw(s, [[0, y], [240, y]], 0.7);
		blob(s, box(-2, 270, 242, 362), FIELD, 1.1);
		for (const [x, y] of [[14, 316], [60, 334], [104, 320], [150, 340], [196, 318], [226, 344], [36, 350], [128, 354]] as P[])
			for (const dx of [-2, 0, 2]) draw(s, [[x + dx * 0.4, y], [x + dx, y - 4]], 0.5);
		shade(s, box(0, 300, 240, 362), -0.9, 5);
	});
	write('formm-ufo-farm', finish(s, '0 0 240 360', [], marks));
}

// The saucer, 64 x 32: rim, lights, and a little pilot under the dome.
{
	const s = sheet(72101);
	const marks = part(s, () => {
		blob(s, [...arc(32, 14, 13, 13, 180, 360, 16)], GLASS, 1);
		blob(s, ellipse(32, 9, 4.4, 5, 16), ALIEN, 0.8);
		for (const x of [30, 34]) blob(s, ellipse(x, 9, 1.4, 1.9, 10), DARK, 0.3);
		draw(s, [[32, 4], [33, 0.6]], 0.5);
		dot(s, 33.2, 0.6, 0.8);
		blob(s, ellipse(32, 18, 31, 7, 36), STEEL, 1.2);
		draw(s, arc(32, 16, 28, 3.4, 10, 170, 12), 0.5);
		for (const [x, c] of [[10, YELLOW], [21, PINK], [32, YELLOW], [43, PINK], [54, YELLOW]] as [number, string][]) blob(s, ellipse(x, 20.4, 2.4, 1.8, 10), c, 0.5);
		blob(s, roundRect(22, 24, 42, 29, 2.4), STEEL, 0.8);
	});
	write('formm-ufo-saucer', finish(s, '0 -1 64 32', [], marks));
}

// The beam, 60 x 236: a pale cone from the saucer to the field.
{
	const s = sheet(72201);
	const cone: P[] = [[22, 0], [38, 0], [60, 236], [0, 236]];
	const marks = part(s, () => {
		fill(s, cone, BEAM);
		for (const y of [40, 90, 140, 190]) draw(s, [[22 - (y / 236) * 22 + 6, y], [38 + (y / 236) * 22 - 6, y]], 0.3);
	});
	write('formm-ufo-beam', finish(s, '0 0 60 236', [], marks).replace('<path fill', '<path opacity=".8" fill'));
}

// The four things in the field, one 60 x 60 cell each, standing on the cell's floor: cow, sheep, scarecrow, tractor.
{
	const s = sheet(72301);
	let marks = '';
	const cell = (i: number, body: (at: (pts: P[]) => P[], ox: number) => void) => {
		const ox = i * 60;
		marks += part(s, () => body((pts) => pts.map(([x, y]) => [x + ox, y] as P), ox));
	};
	// The cow, side on, her head turned to you.
	cell(0, (at, ox) => {
		for (const x of [12, 18, 36, 42]) blob(s, at(box(x - 2.4, 40, x + 2.4, 57)), WHITE, 0.8);
		for (const x of [12, 18, 36, 42]) blob(s, at(box(x - 2.6, 55, x + 2.6, 58)), DARK, 0.6);
		blob(s, at(roundRect(6, 22, 48, 44, 9)), WHITE, 1.1);
		blob(s, at([[14, 23], [24, 22], [26, 30], [18, 34], [12, 30]]), DARK, 0.6);
		blob(s, at([[32, 32], [42, 30], [44, 40], [34, 42]]), DARK, 0.6);
		blob(s, at(ellipse(28, 44, 4, 2.6, 12)), MUZZLE, 0.6);
		draw(s, at([[6, 26], [2, 36], [3, 40]]), 0.8);
		blob(s, at(ellipse(51, 22, 8, 9, 22)), WHITE, 1);
		blob(s, at(ellipse(51, 27, 6, 4, 18)), MUZZLE, 0.8);
		for (const x of [49, 53]) dot(s, x + ox, 27.4, 0.6);
		for (const x of [48, 54]) dot(s, x + ox, 19, 0.9);
		for (const side of [-1, 1]) blob(s, at(ellipse(51 + side * 10, 15, 4, 2.2, 12)), WHITE, 0.7);
		for (const side of [-1, 1]) blob(s, at([[51 + side * 4, 13], [51 + side * 6, 7], [51 + side * 7, 12]]), CREAM, 0.6);
	});
	// The sheep: a cloud of wool on four dark legs.
	cell(1, (at, ox) => {
		for (const x of [20, 26, 34, 40]) blob(s, at(box(x - 1.6, 46, x + 1.6, 58)), DARK, 0.6);
		const wool: P[] = Array.from({ length: 28 }, (_, i) => {
			const a = (i / 28) * Math.PI * 2;
			const r = 1 + 0.08 * Math.sin(a * 7);
			return [30 + Math.cos(a) * 15 * r, 40 + Math.sin(a) * 10 * r] as P;
		});
		blob(s, at(wool), CREAM, 1);
		for (const [x, y] of [[24, 38], [32, 36], [28, 44], [36, 42]] as P[]) draw(s, at(arc(x, y, 2.6, 2, 180, 360, 6)), 0.4);
		blob(s, at(ellipse(45, 34, 5, 6.4, 18)), DARK, 0.9);
		for (const x of [43.4, 46.6]) blob(s, at(ellipse(x, 33, 1, 1, 8)), WHITE, 0.2);
		blob(s, at(ellipse(45, 28.6, 5, 2.6, 12)), CREAM, 0.6);
		void ox;
	});
	// The scarecrow on its post, arms out.
	cell(2, (at, ox) => {
		blob(s, at(box(28.6, 22, 31.4, 59)), SACK, 0.8);
		blob(s, at(box(10, 22, 50, 25)), SACK, 0.7);
		blob(s, at([[18, 22], [42, 22], [40, 44], [20, 44]]), PLAID, 1);
		for (const x of [24, 30, 36]) draw(s, at([[x, 23], [x, 43]]), 0.4);
		for (const y of [28, 34, 40]) draw(s, at([[19, y], [41, y]]), 0.4);
		for (const side of [-1, 1]) {
			blob(s, at([[30 + side * 11, 21], [30 + side * 20, 21], [30 + side * 20, 27], [30 + side * 11, 27]]), PLAID, 0.8);
			for (const dy of [0, 2.4, 4.8]) draw(s, at([[30 + side * 20, 21.6 + dy], [30 + side * 24, 20.6 + dy * 1.2]]), 0.5);
		}
		blob(s, at(ellipse(30, 14, 7, 7.6, 22)), SACK, 1);
		for (const x of [27, 33]) {
			draw(s, at([[x - 1.4, 12.6], [x + 1.4, 14.4]]), 0.6);
			draw(s, at([[x + 1.4, 12.6], [x - 1.4, 14.4]]), 0.6);
		}
		draw(s, at([[26, 18], [28, 19], [30, 18], [32, 19], [34, 18]]), 0.6);
		blob(s, at([[18, 9], [42, 9], [36, 6], [34, 0.6], [26, 0.6], [24, 6]]), STRAW, 1);
		draw(s, at([[25, 6], [35, 6]]), 0.5);
		void ox;
	});
	// The tractor, side on.
	cell(3, (at, ox) => {
		blob(s, at([[8, 44], [8, 34], [30, 32], [32, 22], [46, 22], [48, 44]]), RED, 1.1);
		blob(s, at(box(34, 25, 44, 33)), GLASS, 0.7);
		blob(s, at(box(14, 22, 17, 34)), DARK, 0.6);
		blob(s, at(ellipse(15.5, 21, 2.6, 1.4, 10)), DARK, 0.5);
		for (const y of [37, 40]) draw(s, at([[10, y], [28, y]]), 0.4);
		blob(s, at(ellipse(40, 45, 13, 13, 30)), DARK, 1.1);
		blob(s, at(ellipse(40, 45, 6, 6, 20)), YELLOW, 0.8);
		blob(s, at(ellipse(14, 51, 7, 7, 22)), DARK, 1);
		blob(s, at(ellipse(14, 51, 3, 3, 14)), YELLOW, 0.6);
		void ox;
	});
	write('formm-ufo-things', finish(s, '0 0 240 60', [], marks));
}

// The hold inside the ship, 240 x 360: round portholes onto the stars, a glowing pad, and the pilot with a clipboard.
{
	const s = sheet(72401);
	const marks = part(s, () => {
		blob(s, box(-2, -2, 242, 362), STEEL, 1);
		for (let x = 0; x <= 240; x += 80) draw(s, [[x, 0], [x, 250]], 0.4);
		for (const x of [40, 120, 200]) {
			blob(s, ellipse(x, 70, 24, 24, 36), '#9aa4ad', 1.1);
			blob(s, ellipse(x, 70, 19, 19, 32), NIGHT, 0.9);
			for (const [dx, dy] of [[-8, -6], [6, -10], [2, 8], [-4, 4]] as P[]) blob(s, star(x + dx, 70 + dy, 1.8), MOON, 0.3);
			for (let a = 0; a < 360; a += 45) dot(s, x + Math.cos((a * Math.PI) / 180) * 21.6, 70 + Math.sin((a * Math.PI) / 180) * 21.6, 0.7);
		}
		blob(s, box(-2, 250, 242, 362), '#aab3bb', 1.1);
		for (const y of [276, 310, 344]) draw(s, [[0, y], [240, y]], 0.4);
		blob(s, ellipse(100, 300, 50, 12, 40), BEAM, 1);
		loop(s, ellipse(100, 300, 40, 9, 36), 0.5);
		// The pilot.
		for (const x of [196, 210]) blob(s, capsule([x, 270], [x, 300], 3.4), ALIEN, 0.9);
		blob(s, [[188, 230], [218, 230], [222, 274], [184, 274]], '#c9b6e4', 1);
		for (const [a, b] of [[[188, 236], [180, 262]], [[218, 236], [222, 252]]] as [P, P][]) blob(s, capsule(a, b, 3.4), ALIEN, 0.9);
		blob(s, roundRect(166, 244, 188, 270, 2), SACK, 0.9);
		blob(s, box(169, 248, 185, 268), WHITE, 0.6);
		for (const y of [253, 258, 263]) draw(s, [[171, y], [183, y]], 0.4);
		draw(s, [[171, 253], [174, 256], [179, 249]], 0.7);
		blob(s, ellipse(203, 208, 17, 19, 32), ALIEN, 1.1);
		for (const side of [-1, 1]) blob(s, ellipse(203 + side * 7, 208, 5, 7, 16), DARK, 0.6);
		for (const side of [-1, 1]) blob(s, ellipse(203 + side * 7 - 1.4, 205, 1.4, 1.8, 8), WHITE, 0.2);
		draw(s, arc(203, 218, 4, 2.4, 20, 160, 8), 0.8);
		for (const side of [-1, 1]) {
			draw(s, [[203 + side * 6, 190], [203 + side * 10, 180]], 0.8);
			blob(s, ellipse(203 + side * 10, 178.6, 2.4, 2.4, 10), PINK, 0.6);
		}
		for (const x of [196, 210]) blob(s, ellipse(x, 302, 6, 2.6, 14), DARK, 0.7);
	});
	write('formm-ufo-hold', finish(s, '0 0 240 360', [], marks));
}
