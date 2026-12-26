// The moves on the Conditionals battle page: each of Pip's attacks as it travels and as it lands on Sprig, the do-nothing bubble, and Sprig's two moves landing on Pip. All share the 240 x 170 scene.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish, onAccent } from './computed-chain-kit.ts';
import { FX, FY, PX, PY, VIEW } from './conditionals-battle-scene.ts';

const SNOW = '#f3f6fa';
const RAIN = '#a9bccf';

const spikes = (cx: number, cy: number, inner: number, outer: number, n: number, turn = 0): P[] =>
	Array.from({ length: n * 2 }, (_, i): P => {
		const a = (i / (n * 2)) * Math.PI * 2 + turn;
		const r = i % 2 ? inner : outer;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
	});

// Fireball in flight: a ball of flame at Sprig, its tail pointing back down to Pip. The page slides it in from Pip.
function fireball(): string {
	const s = sheet(9801);
	const [x, y] = [FX - 6, FY + 4];
	const tail: P[] = [[x - 6, y - 10], [x - 40, y + 20], [x - 30, y + 4], [x - 46, y + 10], [x - 10, y + 10]];
	const ball = spikes(x, y, 10, 14, 8);
	const core = ellipse(x, y, 6, 6, 12);
	dab(s, tail, RED);
	dab(s, ball, RED);
	dab(s, core, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, tail, 1.1);
		loop(s, ball, 1.4);
		loop(s, core, 1);
	});
	return finish(s, VIEW, [], marks);
}

// Fireball lands: a burst over Sprig, with smoke curling off its ears.
function fireburst(): string {
	const s = sheet(9811);
	const burst = spikes(FX - 8, FY + 4, 18, 32, 9);
	const core = spikes(FX - 8, FY + 4, 9, 16, 7, 0.3);
	dab(s, burst, RED);
	dab(s, core, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, burst, 1.5);
		loop(s, core, 1.1);
	});
	for (const [x, lean] of [[FX - 22, 1], [FX + 24, -1]] as P[])
		draw(s, Array.from({ length: 10 }, (_, i): P => [x + Math.sin(i * 0.9) * 3 * lean, FY - 40 - i * 2.6]), 1.1);
	return finish(s, VIEW, [], marks);
}

const cloud = (cx: number, cy: number): P[] => [
	...arc(cx - 24, cy + 4, 15, 11, 90, 270, 8),
	...arc(cx - 6, cy - 4, 17, 12, 180, 330, 8),
	...arc(cx + 18, cy, 16, 12, 210, 360, 8),
	...arc(cx + 24, cy + 8, 11, 8, 270, 450, 8),
	[cx - 24, cy + 15],
];

// Downpour gathers: a rain cloud parks over Sprig.
function downpour(): string {
	const s = sheet(9821);
	const shape = cloud(FX, 12);
	dab(s, shape, RAIN);
	const marks = onAccent(s, () => {
		loop(s, shape, 1.6);
		shade(s, [[FX - 30, 20], [FX + 30, 20], [FX + 28, 25], [FX - 26, 25]], -0.9, 2.2);
	});
	return finish(s, VIEW, [], marks);
}

// Downpour lands: the cloud empties on Sprig and a puddle spreads on its mound.
function soaked(): string {
	const s = sheet(9831);
	const shape = cloud(FX, 12);
	const puddle = ellipse(FX, 92, 44, 5, 22);
	dab(s, shape, RAIN);
	dab(s, puddle, BLUE);
	const marks = onAccent(s, () => {
		loop(s, shape, 1.6);
		shade(s, [[FX - 30, 20], [FX + 30, 20], [FX + 28, 25], [FX - 26, 25]], -0.9, 2.2);
		loop(s, puddle, 1.1);
	});
	for (let i = 0; i < 11; i++) {
		const x = FX - 36 + i * 7.5;
		const top = 30 + (i % 3) * 9;
		draw(s, [[x, top], [x - 3, top + 10]], 1.3);
		draw(s, [[x - 5, top + 24], [x - 8, top + 33]], 1.3);
	}
	for (const [x, y] of [[FX - 40, 88], [FX + 40, 89], [FX - 16, 95]] as P[]) draw(s, arc(x, y, 5, 4, 200, 340, 6), 0.9);
	return finish(s, VIEW, [], marks);
}

// Pounce in flight: three speed lines and a scuff of dust streak from Pip up to Sprig.
function pounce(): string {
	const s = sheet(9841);
	for (const [dx, dy] of [[0, 0], [8, 10], [-6, 12]] as P[])
		draw(s, [[PX + 30 + dx, PY - 20 + dy], [PX + 62 + dx, PY - 44 + dy], [FX - 34 + dx, FY + 8 + dy]], 1.3);
	for (const [x, y, r] of [[PX + 34, PY - 8, 5], [PX + 44, PY - 4, 4], [PX + 26, PY - 2, 3.5]] as const) loop(s, ellipse(x, y, r, r * 0.8, 10), 0.9);
	return finish(s, VIEW, []);
}

// Pounce lands: a star of impact on Sprig and three scratch marks across it.
function scratched(): string {
	const s = sheet(9851);
	const star = spikes(FX - 4, FY - 2, 12, 24, 6, 0.2);
	dab(s, star, YELLOW);
	const marks = onAccent(s, () => loop(s, star, 1.4));
	for (const dx of [-12, 0, 12]) draw(s, [[FX + dx - 14, FY - 22], [FX + dx - 4, FY - 2], [FX + dx + 8, FY + 20]], 2.2);
	return finish(s, VIEW, [], marks);
}

// Snowball in flight: a packed ball of snow with a cold trail.
function snowball(): string {
	const s = sheet(9861);
	const [x, y] = [FX - 6, FY + 4];
	const ball = ellipse(x, y, 11, 10, 18);
	dab(s, ball, SNOW);
	const marks = onAccent(s, () => {
		loop(s, ball, 1.5);
		shade(s, arc(x, y, 9, 8, 20, 120, 8).concat([[x, y]]), -0.9, 2.4);
	});
	for (const dy of [-6, 0, 6]) draw(s, [[x - 16, y + 6 + dy], [x - 42, y + 22 + dy]], 1);
	return finish(s, VIEW, [], marks);
}

// Snowball lands: snow splatted over Sprig, chunks flying and icicles on its mound.
function frozen(): string {
	const s = sheet(9871);
	const splat = [...spikes(FX, FY - 2, 16, 24, 7, 0.4)];
	const chunks = [ellipse(FX - 44, 22, 4, 3.4, 10), ellipse(FX + 42, 18, 3.4, 3, 10), ellipse(FX - 46, 54, 3, 2.6, 10), ellipse(FX + 46, 48, 4, 3.4, 10)];
	const icicles: P[][] = [-44, -26, -8, 12, 30, 46].map((dx, i): P[] => [[FX + dx - 3.5, 99], [FX + dx + 3.5, 99], [FX + dx, 107 + (i % 2) * 6]]);
	dab(s, splat, SNOW);
	for (const chunk of chunks) dab(s, chunk, SNOW);
	for (const icicle of icicles) dab(s, icicle, BLUE);
	const marks = onAccent(s, () => {
		loop(s, splat, 1.4);
		for (const chunk of chunks) loop(s, chunk, 1);
		for (const icicle of icicles) loop(s, icicle, 0.9);
		for (const side of [-1, 1]) {
			dot(s, FX + side * 7, FY - 4, 1.8);
			draw(s, [[FX + side * 12, FY - 10], [FX + side * 3, FY - 8]], 1);
		}
		draw(s, arc(FX, FY + 9, 5, 2.4, 200, 340, 8), 1.1);
	});
	return finish(s, VIEW, [], marks);
}

// Nothing happened: a bubble of three dots over Pip, and two wobble marks beside it.
function nothing(): string {
	const s = sheet(9881);
	const [bx, by] = [PX + 48, PY - 52];
	const bubble: P[] = [...arc(bx, by, 20, 12, 130, 410, 24), [bx - 18, by + 16], [bx - 10, by + 9]];
	loop(s, bubble, 1.4);
	for (const dx of [-8, 0, 8]) dot(s, bx + dx, by, 2.2);
	for (const side of [-1, 1]) {
		draw(s, arc(PX + side * 38, PY - 6, 5, 9, side < 0 ? 120 : -60, side < 0 ? 240 : 60, 8), 1.1);
		draw(s, arc(PX + side * 44, PY - 6, 5, 12, side < 0 ? 120 : -60, side < 0 ? 240 : 60, 8), 0.9);
	}
	return finish(s, VIEW, [bubble]);
}

// Thorn whip lands on Pip: briars burst from its mound and wind round it.
function thorns(): string {
	const s = sheet(9891);
	const [cx, cy] = [PX, PY + 22];
	const vines: P[][] = [
		[[cx - 50, cy], [cx - 38, cy - 18], [cx - 14, cy - 24], [cx + 16, cy - 18], [cx + 30, cy - 32], [cx + 24, cy - 48]],
		[[cx + 48, cy], [cx + 32, cy - 10], [cx, cy - 8], [cx - 28, cy - 18], [cx - 32, cy - 38], [cx - 20, cy - 50]],
	];
	const leaves: P[][] = [[cx - 40, cy - 18], [cx + 30, cy - 32], [cx - 32, cy - 38], [cx + 24, cy - 48], [cx + 32, cy - 10]].map(([x, y]): P[] => [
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

// Dew spray lands on Pip: a fan of fat drops arrives from Sprig's side and splashes.
function dew(): string {
	const s = sheet(9901);
	const drops = [[PX + 40, PY - 40, 5], [PX + 28, PY - 30, 4], [PX + 52, PY - 24, 4.4], [PX + 18, PY - 44, 3.6], [PX + 4, PY - 34, 4], [PX + 36, PY - 12, 3.6]] as const;
	const shapes = drops.map(([x, y, r]): P[] => [
		...arc(x, y, r, r, -20, 200, 10),
		[x + r * 0.9, y - r * 1.8],
	]);
	for (const shape of shapes) dab(s, shape, BLUE);
	const marks = onAccent(s, () => {
		for (const shape of shapes) loop(s, shape, 1);
	});
	for (const [x, y] of [[PX - 22, PY - 26], [PX + 22, PY - 26], [PX - 30, PY - 8]] as P[]) {
		draw(s, [[x, y], [x - 4, y - 6]], 0.9);
		draw(s, [[x + 2, y - 1], [x + 3, y - 8]], 0.9);
		draw(s, [[x + 4, y], [x + 9, y - 5]], 0.9);
	}
	return finish(s, VIEW, [], marks);
}

write('bt-fire', fireball());
write('bt-fire-hit', fireburst());
write('bt-rain', downpour());
write('bt-rain-hit', soaked());
write('bt-paw', pounce());
write('bt-paw-hit', scratched());
write('bt-snow', snowball());
write('bt-snow-hit', frozen());
write('bt-miss', nothing());
write('bt-thorns', thorns());
write('bt-dew', dew());
