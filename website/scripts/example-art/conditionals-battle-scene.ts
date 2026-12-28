// The monster battle on the Conditionals battle page: the meadow, both creatures standing and fainted, the name plates and the message box. Every layer shares the 240 x 170 scene except the plate and the box.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

export const VIEW = '0 0 240 170';
// Sprig, the wild one, stands on the far mound centred (176, 90); Pip, yours, sits on the near one centred (64, 154).
export const [FX, FY] = [176, 62];
export const [PX, PY] = [64, 132];
const R = 25;

function field(): string {
	const s = sheet(9101);
	// The horizon, with two far hills and a row of bushes under the foe's plate.
	draw(s, [[0, 58], [30, 54], [60, 57], [96, 52], [128, 56], [240, 54]], 1.2);
	draw(s, [...arc(40, 58, 26, 12, 180, 360, 12)], 1);
	draw(s, [...arc(214, 56, 30, 10, 180, 360, 12)], 1);
	for (const x of [10, 22, 34, 88, 100]) draw(s, arc(x, 58, 6, 5, 180, 360, 6), 0.9);

	const sun = ellipse(124, 22, 8, 8, 16);
	dab(s, sun, YELLOW);
	let marks = onAccent(s, () => loop(s, sun, 1.2));
	for (let a = 0; a < 360; a += 45) {
		const r = (a * Math.PI) / 180;
		draw(s, [[124 + Math.cos(r) * 11, 22 + Math.sin(r) * 11], [124 + Math.cos(r) * 15, 22 + Math.sin(r) * 15]], 0.8);
	}
	draw(s, [...arc(140, 40, 8, 6, 180, 360, 8), ...arc(152, 36, 9, 8, 200, 360, 8), [160, 40], [132, 40]], 1);

	// The far mound and the near one, hatched underneath.
	for (const [cx, cy, rx, ry] of [[176, 90, 54, 10], [64, 154, 62, 12]] as const) {
		loop(s, ellipse(cx, cy, rx, ry, 28), 1.4);
		shade(s, arc(cx, cy, rx - 2, ry - 2, 10, 170, 12), 0.5, 2.6);
		for (const dx of [-rx + 8, -rx / 3, rx / 3, rx - 10]) draw(s, [[cx + dx, cy - ry + 3], [cx + dx - 2, cy - ry - 3]], 0.8);
	}
	for (const [x, y] of [[12, 112], [118, 104], [104, 76], [30, 80], [140, 128], [226, 104]] as P[])
		for (const [dx, dy] of [[-3, -6], [0, -8], [3, -5]]) draw(s, [[x, y], [x + dx, y + dy]], 0.8);
	for (const [x, y] of [[150, 160], [232, 164]] as P[]) {
		draw(s, [[x, y + 4], [x + 1, y - 6]], 0.9);
		const bloom = ellipse(x + 1, y - 9, 3, 3, 10);
		dab(s, bloom, YELLOW);
		marks += onAccent(s, () => loop(s, bloom, 0.9));
	}
	return finish(s, VIEW, [], marks);
}

// Sprig front-on: a round puff with leaf ears and pink cheeks.
export function sprig(s: Sheet): string {
	const ears: P[][] = [-1, 1].map((side): P[] => [
		[FX + side * 12, FY - 19], [FX + side * 25, FY - 38], [FX + side * 15, FY - 48], [FX + side * 5, FY - 27],
	]);
	for (const ear of ears) dab(s, ear, GREEN);
	for (const side of [-1, 1]) dab(s, ellipse(FX + side * 15, FY + 5, 4.4, 3, 10), PINK);
	const marks = onAccent(s, () => {
		for (const ear of ears) loop(s, ear, 1.3);
		for (const side of [-1, 1]) draw(s, [[FX + side * 11, FY - 23], [FX + side * 20, FY - 40]], 0.7);
	});
	loop(s, ellipse(FX, FY, R, R * 0.9, 30), 1.8);
	shade(s, arc(FX, FY, R - 2, R * 0.9 - 2, 20, 120, 10), -0.9, 2.6);
	for (const side of [-1, 1]) {
		loop(s, ellipse(FX + side * 9, FY - 4, 4.4, 5.4, 14), 1.1);
		dot(s, FX + side * 9 + 0.8, FY - 3, 2);
		loop(s, ellipse(FX + side * 11, FY + 23, 6, 3, 12), 1.2);
	}
	draw(s, arc(FX, FY + 6, 5, 3.2, 20, 160, 8), 1.2);
	return marks;
}

function standingSprig(): string {
	const s = sheet(9201);
	const marks = sprig(s);
	return finish(s, VIEW, [ellipse(FX, FY, R, R * 0.9, 30)], marks);
}

// Sprig fainted: slumped flat on its mound, ears flopped, eyes crossed out.
function faintedSprig(): string {
	const s = sheet(9301);
	const [cx, cy] = [FX, FY + 14];
	const body = ellipse(cx, cy, R + 4, R * 0.62, 30);
	const ears: P[][] = [-1, 1].map((side): P[] => [
		[cx + side * 20, cy - 8], [cx + side * 40, cy - 4], [cx + side * 46, cy + 6], [cx + side * 26, cy + 2],
	]);
	for (const ear of ears) dab(s, ear, GREEN);
	for (const side of [-1, 1]) dab(s, ellipse(cx + side * 16, cy + 4, 4.4, 2.6, 10), PINK);
	const marks = onAccent(s, () => {
		for (const ear of ears) loop(s, ear, 1.3);
		for (const side of [-1, 1]) draw(s, [[cx + side * 24, cy - 4], [cx + side * 40, cy + 2]], 0.7);
	});
	loop(s, body, 1.8);
	shade(s, arc(cx, cy, R + 2, R * 0.62 - 2, 20, 150, 10), -0.9, 2.6);
	for (const side of [-1, 1]) {
		const ex = cx + side * 9;
		draw(s, [[ex - 3.5, cy - 7], [ex + 3.5, cy - 1]], 1.3);
		draw(s, [[ex + 3.5, cy - 7], [ex - 3.5, cy - 1]], 1.3);
	}
	draw(s, Array.from({ length: 7 }, (_, i): P => [cx - 6 + i * 2, cy + 6 + (i % 2 ? 1.6 : -0.6)]), 1.1);
	// A little swirl above it.
	draw(s, Array.from({ length: 22 }, (_, i): P => {
		const a = i * 0.55;
		return [cx + 2 + Math.cos(a) * (2 + i * 0.45), cy - 26 + Math.sin(a) * (1 + i * 0.22)];
	}), 1);
	return finish(s, VIEW, [body], marks);
}

// Pip from behind: a pink round back, two pointed ears and a curled tail.
export function pip(s: Sheet): string {
	const body: P[] = arc(PX, PY, 27, 24, 150, 390, 26);
	const ears: P[][] = [
		[[PX - 18, PY - 16], [PX - 26, PY - 40], [PX - 6, PY - 24]],
		[[PX + 18, PY - 16], [PX + 26, PY - 40], [PX + 6, PY - 24]],
	];
	draw(s, [[PX + 25, PY + 12], [PX + 38, PY + 6], [PX + 45, PY - 7], [PX + 41, PY - 19], [PX + 33, PY - 18], [PX + 33, PY - 10], [PX + 39, PY - 9]], 1.6);
	dab(s, body, PINK);
	for (const ear of ears) dab(s, ear, PINK);
	return onAccent(s, () => {
		loop(s, body, 1.8);
		for (const ear of ears) loop(s, ear, 1.4);
		draw(s, [[PX - 20, PY - 22], [PX - 22, PY - 33]], 0.7);
		draw(s, [[PX + 20, PY - 22], [PX + 22, PY - 33]], 0.7);
		shade(s, arc(PX, PY, 24, 21, 10, 80, 8).concat([[PX, PY]]), -0.9, 2.4);
		for (const x of [PX - 8, PX, PX + 8]) draw(s, [[x, PY - 16], [x + 1.5, PY - 9]], 0.7);
	});
}

function standingPip(): string {
	const s = sheet(9401);
	const marks = pip(s);
	return finish(s, VIEW, [arc(PX, PY, 27, 24, 150, 390, 26)], marks);
}

// Pip fainted: flat on its tummy, ears down, tail limp, three stars circling.
function faintedPip(): string {
	const s = sheet(9501);
	const [cx, cy] = [PX, PY + 12];
	const body: P[] = arc(cx, cy, 33, 14, 175, 365, 26);
	const ears: P[][] = [
		[[cx - 22, cy - 8], [cx - 42, cy - 2], [cx - 26, cy + 2]],
		[[cx + 22, cy - 8], [cx + 42, cy - 2], [cx + 26, cy + 2]],
	];
	draw(s, [[cx + 32, cy + 6], [cx + 44, cy + 8], [cx + 52, cy + 6], [cx + 56, cy + 9]], 1.5);
	dab(s, body, PINK);
	for (const ear of ears) dab(s, ear, PINK);
	const stars = [[cx - 14, cy - 26], [cx + 2, cy - 32], [cx + 18, cy - 25]].map(([x, y]): P[] =>
		Array.from({ length: 10 }, (_, i): P => {
			const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
			const r = i % 2 ? 2.2 : 5;
			return [x + Math.cos(a) * r, y + Math.sin(a) * r];
		}),
	);
	for (const star of stars) dab(s, star, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, body, 1.8);
		for (const ear of ears) loop(s, ear, 1.4);
		shade(s, arc(cx, cy, 30, 11, 10, 60, 8).concat([[cx, cy]]), -0.9, 2.4);
		for (const star of stars) loop(s, star, 0.9);
	});
	draw(s, arc(cx + 2, cy - 28, 24, 6, 160, 380, 18), 0.8);
	return finish(s, VIEW, [body], marks);
}

// A tiny pen alphabet for the plate: each glyph is 5 wide and 8 tall.
const GLYPHS: Record<string, P[][]> = {
	L: [[[0.4, 0], [0, 8], [5, 7.8]]],
	v: [[[0, 3.2], [2.5, 8], [5, 3.2]]],
	'5': [[[5, 0], [0.6, 0], [0.2, 3.8], [3.4, 3.2], [5, 5], [4.6, 7.2], [2.4, 8.2], [0, 7.4]]],
	H: [[[0, 0], [0, 8]], [[5, 0], [5, 8]], [[0, 4], [5, 4]]],
	P: [[[0, 8.2], [0, 0], [3.6, 0], [5.2, 1.6], [4.8, 3.6], [3, 4.2], [0, 4.2]]],
};

function letters(s: Sheet, text: string, x: number, y: number, k = 1): void {
	[...text].forEach((char, i) => {
		for (const stroke of GLYPHS[char] ?? []) draw(s, stroke.map(([gx, gy]): P => [x + (i * 7 + gx) * k, y + gy * k]), 1.2);
	});
}

// The name plate: 112 x 34. The name is page text at the top left; Lv5 sits top right; the bar's trough runs x 30 to 104, y 22 to 29.
function plate(): string {
	const s = sheet(9601);
	const frame = roundRect(2, 2, 110, 32, 5);
	loop(s, frame, 1.6);
	draw(s, [[6, 18], [106, 18.5]], 0.6);
	letters(s, 'Lv5', 78, 4.5, 1.35);
	letters(s, 'HP', 9, 21.5, 0.9);
	loop(s, roundRect(30, 22, 104, 29, 2), 1.1);
	return finish(s, '0 0 112 34', [frame]);
}

// The message box: 240 x 44, stretched to fit the box.
function box(): string {
	const s = sheet(9701);
	const frame = roundRect(2, 2, 238, 42, 6);
	loop(s, frame, 1.6);
	loop(s, roundRect(6, 6, 234, 38, 4), 0.7);
	return finish(s, '0 0 240 44', [frame]).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('bt-field', field());
write('bt-sprig', standingSprig());
write('bt-sprig-down', faintedSprig());
write('bt-pip', standingPip());
write('bt-pip-down', faintedPip());
write('bt-plate', plate());
write('bt-box', box());
