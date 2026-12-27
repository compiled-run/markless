// The monster battle for the Conditionals "@switch" variants: a meadow, your creature from behind, the wild one on its far mound, and one drawn attack per move.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 170. The wild one stands on a mound centred (176, 90); yours sits on one centred (64, 154).
const VIEW = '0 0 240 170';
const [FX, FY] = [176, 62];
const R = 25;
const SNOW = '#f3f6fa';
const RAIN = '#a9bccf';
const ICE = '#cfe3f1';

const spikes = (cx: number, cy: number, inner: number, outer: number, n: number, squash = 1): P[] =>
	Array.from({ length: n * 2 }, (_, i): P => {
		const a = (i / (n * 2)) * Math.PI * 2;
		const r = i % 2 ? inner : outer;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * squash];
	});

function field(): string {
	const s = sheet(8101);
	draw(s, [[0, 56], [24, 50], [52, 47], [80, 52], [112, 46], [146, 51], [190, 47], [240, 53]], 1.3);

	const sun = ellipse(26, 22, 10, 10, 18);
	dab(s, sun, YELLOW);
	let marks = onAccent(s, () => loop(s, sun, 1.3));
	for (let a = 0; a < 360; a += 45) {
		const r = (a * Math.PI) / 180;
		draw(s, [[26 + Math.cos(r) * 14, 22 + Math.sin(r) * 14], [26 + Math.cos(r) * 19, 22 + Math.sin(r) * 19]], 0.9);
	}
	draw(s, [...arc(92, 26, 9, 7, 180, 360, 8), ...arc(106, 22, 10, 9, 200, 360, 8), ...arc(120, 27, 8, 6, 220, 360, 8), [128, 29], [84, 29]], 1.1);

	// The far mound and the near one, hatched underneath.
	for (const [cx, cy, rx, ry] of [[176, 90, 54, 10], [64, 154, 62, 12]] as const) {
		loop(s, ellipse(cx, cy, rx, ry, 28), 1.4);
		shade(s, arc(cx, cy, rx - 2, ry - 2, 10, 170, 12), 0.5, 2.6);
		for (const dx of [-rx + 8, -rx / 3, rx / 3, rx - 10]) draw(s, [[cx + dx, cy - ry + 3], [cx + dx - 2, cy - ry - 3]], 0.8);
	}
	for (const [x, y] of [[12, 116], [124, 112], [100, 76], [30, 80], [140, 162]] as P[])
		for (const [dx, dy] of [[-3, -6], [0, -8], [3, -5]]) draw(s, [[x, y], [x + dx, y + dy]], 0.8);

	// Three flowers at the near edge, bottom right.
	for (const [x, y] of [[196, 136], [218, 148], [176, 152]] as P[]) {
		draw(s, [[x, y + 4], [x + 1, y + 16]], 1);
		draw(s, [[x + 1, y + 11], [x + 6, y + 8]], 0.8);
		const bloom = spikes(x, y, 2.6, 5.4, 5);
		dab(s, bloom, YELLOW);
		marks += onAccent(s, () => {
			loop(s, bloom, 1);
			dot(s, x, y, 1.2);
		});
	}

	marks += pip(s);
	marks += foe(s);
	return finish(s, VIEW, [ellipse(FX, FY, R, R * 0.9, 30)], marks);
}

// The wild one: a round puff with leaf ears and pink cheeks, front-on. Returns its marks on pastel.
function foe(s: Sheet): string {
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

// Yours, seen from behind: a pink round back, two pointed ears, and a curled tail. Returns its marks on pastel.
function pip(s: Sheet): string {
	const body: P[] = arc(64, 132, 27, 24, 150, 390, 26);
	const ears: P[][] = [
		[[46, 116], [38, 92], [58, 108]],
		[[82, 116], [90, 92], [70, 108]],
	];
	draw(s, [[89, 144], [102, 138], [109, 125], [105, 113], [97, 114], [97, 122], [103, 123]], 1.6);
	dab(s, body, PINK);
	for (const ear of ears) dab(s, ear, PINK);
	return onAccent(s, () => {
		loop(s, body, 1.8);
		for (const ear of ears) loop(s, ear, 1.4);
		draw(s, [[44, 110], [42, 99]], 0.7);
		draw(s, [[84, 110], [86, 99]], 0.7);
		shade(s, arc(64, 132, 24, 21, 10, 80, 8).concat([[64, 132]]), -0.9, 2.4);
		for (const x of [56, 64, 72]) draw(s, [[x, 116], [x + 1.5, 123]], 0.7);
	});
}

// Fireball: a ball of fire streaks in from yours and bursts on the wild one, who smokes.
function fireball(): string {
	const s = sheet(8201);
	const trail: P[][] = [
		[[96, 118], [146, 76], [152, 86]],
		[[110, 126], [150, 86], [154, 96]],
		[[92, 102], [146, 68], [148, 78]],
	];
	const burst = spikes(FX - 14, FY + 6, 16, 30, 9);
	const core = spikes(FX - 14, FY + 6, 9, 15, 7);
	for (const streak of trail) dab(s, streak, RED);
	dab(s, burst, RED);
	dab(s, core, YELLOW);
	const marks = onAccent(s, () => {
		for (const streak of trail) loop(s, streak, 1.1);
		loop(s, burst, 1.5);
		loop(s, core, 1.1);
	});
	for (const [x, lean] of [[FX + 8, 1], [FX + 20, -1]] as P[])
		draw(s, Array.from({ length: 10 }, (_, i): P => [x + Math.sin(i * 0.9) * 3 * lean, FY - 26 - i * 3]), 1.1);
	return finish(s, VIEW, [], marks);
}

// Downpour: a cloud parks over the wild one and soaks it; a puddle spreads on its mound.
function downpour(): string {
	const s = sheet(8301);
	const cloud: P[] = [...arc(FX - 24, 14, 15, 11, 90, 270, 8), ...arc(FX - 6, 6, 17, 12, 180, 330, 8), ...arc(FX + 18, 10, 16, 12, 210, 360, 8), ...arc(FX + 24, 18, 11, 8, 270, 450, 8), [FX - 24, 25]];
	const puddle = ellipse(FX, 92, 42, 5, 22);
	dab(s, cloud, RAIN);
	dab(s, puddle, BLUE);
	const marks = onAccent(s, () => {
		loop(s, cloud, 1.6);
		shade(s, [[FX - 30, 20], [FX + 30, 20], [FX + 28, 25], [FX - 26, 25]], -0.9, 2.2);
		loop(s, puddle, 1.1);
	});
	for (let i = 0; i < 11; i++) {
		const x = FX - 36 + i * 7.5;
		const top = 30 + (i % 3) * 9;
		draw(s, [[x, top], [x - 3, top + 10]], 1.3);
		draw(s, [[x - 5, top + 24], [x - 8, top + 33]], 1.3);
	}
	for (const [x, y] of [[FX - 38, 88], [FX + 38, 89], [FX - 16, 94]] as P[]) draw(s, arc(x, y, 5, 4, 200, 340, 6), 0.9);
	return finish(s, VIEW, [], marks);
}

// Thorns: thick briars burst from the mound and wind round the wild one.
function thorns(): string {
	const s = sheet(8401);
	const vines: P[][] = [
		[[FX - 46, 90], [FX - 36, 74], [FX - 14, 70], [FX + 16, 76], [FX + 30, 64], [FX + 26, 48]],
		[[FX + 44, 90], [FX + 30, 82], [FX, 84], [FX - 26, 76], [FX - 30, 56], [FX - 18, 46]],
	];
	const leaves: P[][] = [[FX - 38, 74], [FX + 30, 64], [FX - 30, 56], [FX + 26, 48], [FX + 30, 82]].map(([x, y]) => [
		[x, y], [x + 8, y - 9], [x + 16, y - 5], [x + 8, y + 1],
	]);
	const thornsOn = (vine: P[]): P[][] =>
		vine.slice(1).map(([bx, by], i): P[] => {
			const [ax, ay] = vine[i] ?? [bx, by];
			const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
			const len = Math.hypot(bx - ax, by - ay) || 1;
			const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
			const side = i % 2 ? 1 : -1;
			return [[mx - ux * 3, my - uy * 3], [mx - uy * 7 * side, my + ux * 7 * side], [mx + ux * 3, my + uy * 3]];
		});
	const bands = vines.map((vine): P[] => [...vine.map(([x, y]): P => [x, y - 2.2]), ...[...vine].reverse().map(([x, y]): P => [x, y + 2.2])]);
	for (const band of bands) dab(s, band, GREEN);
	for (const leaf of leaves) dab(s, leaf, GREEN);
	const marks = onAccent(s, () => {
		for (const band of bands) loop(s, band, 1.2);
		for (const leaf of leaves) loop(s, leaf, 1.1);
	});
	for (const vine of vines) for (const thorn of thornsOn(vine)) draw(s, thorn, 1.2);
	return finish(s, VIEW, [], marks);
}

// Snowball: the wild one frozen in a block of ice, with snow flying and icicles on its mound.
function snowball(): string {
	const s = sheet(8501);
	const block: P[] = [[FX - 34, 90], [FX - 36, 18], [FX + 34, 14], [FX + 36, 90]];
	const chunks = [ellipse(FX - 46, 22, 4, 3.4, 10), ellipse(FX + 46, 18, 3.4, 3, 10), ellipse(FX - 48, 56, 3, 2.6, 10), ellipse(FX + 48, 48, 4, 3.4, 10)];
	const icicles: P[][] = [-44, -26, -8, 12, 30, 46].map((dx, i): P[] => [[FX + dx - 3.5, 99], [FX + dx + 3.5, 99], [FX + dx, 107 + (i % 2) * 6]]);
	dab(s, block, ICE);
	for (const chunk of chunks) dab(s, chunk, SNOW);
	for (const icicle of icicles) dab(s, icicle, BLUE);
	const frozen = onAccent(s, () => {
		foe(s);
		loop(s, block, 1.6);
		for (const [x, y] of [[FX - 28, 26], [FX - 24, 32]] as P[]) draw(s, [[x, y], [x + 10, y - 2]], 1);
		draw(s, [[FX + 26, 74], [FX + 30, 62]], 1);
		chunks.forEach((chunk) => loop(s, chunk, 1));
		icicles.forEach((icicle) => loop(s, icicle, 0.9));
	});
	return finish(s, VIEW, [], frozen);
}

// Nothing happens: the wild one is unbothered, with a bubble of three dots.
function nothing(): string {
	const s = sheet(8601);
	const bubble: P[] = [...arc(FX + 38, FY - 38, 21, 13, 120, 420, 24), [FX + 22, FY - 22], [FX + 26, FY - 30]];
	loop(s, bubble, 1.4);
	for (const dx of [-8, 0, 8]) dot(s, FX + 38 + dx, FY - 38, 2.2);
	return finish(s, VIEW, [bubble]);
}

write('sw-battle-field', field());
write('sw-battle-fireball', fireball());
write('sw-battle-downpour', downpour());
write('sw-battle-thorns', thorns());
write('sw-battle-snowball', snowball());
write('sw-battle-nothing', nothing());
