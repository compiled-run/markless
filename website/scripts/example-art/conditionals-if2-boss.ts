// The boss fight under "Show one thing or the other" on the Conditionals page: the party's three pathetic attacks, the mage's spell taking them out one at a time, the run, and her own rare defeat. Every layer shares the 240 x 250 field; each adventurer is a two-frame strip, standing and knocked flat.
import { YELLOW, PINK, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, dust, spark, sweat } from './conditionals-if-kit.ts';
import type { Kind, Pose } from './conditionals-if-kit.ts';
import { GROUND, VIEW, done, gemOf, mage } from './conditionals-if2-kit.ts';
import type { MagePose } from './conditionals-if2-kit.ts';
import { BLUE, onAccent } from './computed-chain-kit.ts';

// She floats over the right of the field, larger than in the variants; the party stands on the ground to her left.
const HER = { x: 150, y: 108, k: 1.3 };
const K = 1.55;
const PARTY: Record<Kind, number> = { mage: 22, archer: 58, hero: 94 };

const spikes = (cx: number, cy: number, inner: number, outer: number, n: number, turn = 0): P[] =>
	Array.from({ length: n * 2 }, (_, i): P => {
		const a = (i / (n * 2)) * Math.PI * 2 + turn;
		const r = i % 2 ? inner : outer;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
	});

function her(seed: number, pose: MagePose): string {
	const s = sheet(seed);
	const [paper, glow, dark]: P[][][] = [[], [], []];
	const marks = mage(s, HER.x, HER.y, HER.k, pose, paper, glow, dark);
	if (pose === 'beaten') {
		// A sweat drop and shock lines around her head.
		const [hx, hy] = [HER.x, HER.y - 32 * HER.k];
		sweat(s, hx + 17, hy - 8);
		for (const a of [200, 235, 305, 340]) {
			const r = (a * Math.PI) / 180;
			draw(s, [[hx + Math.cos(r) * 19, hy + Math.sin(r) * 19], [hx + Math.cos(r) * 25, hy + Math.sin(r) * 25]], 1);
		}
	}
	return inner(done(s, VIEW, paper, marks, glow, dark));
}

const nest = (inner: string, dx = 0, transform = '') =>
	`<g transform="translate(${dx} 0) ${transform}"><svg width="240" height="250" viewBox="${VIEW}">${inner}</svg></g>`;
const inner = (svg: string) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));

/** One adventurer in one pose, alone on the field. */
function body(kind: Kind, pose: Pose, seed: number, run = false): string {
	const s = sheet(seed);
	const paper: P[][] = [];
	const x = PARTY[kind];
	const marks = adventurer(s, { kind, x, foot: GROUND, dir: run ? -1 : 1, pose, size: K, paper, streak: run });
	if (run) dust(s, x + 20, GROUND, -1);
	return inner(done(s, VIEW, paper, marks));
}

/** Knocked flat: the standing drawing squashed onto the ground, scorched, smoke off it and a spiral over the head. */
function flat(kind: Kind, seed: number): string {
	const x = PARTY[kind];
	const squash = nest(body(kind, 'stand', seed), 0, `translate(0 ${GROUND}) scale(1.12 0.28) translate(${-x * 0.107} ${-GROUND})`);
	const s = sheet(seed + 7);
	shade(s, [[x - 16, GROUND - 22], [x + 16, GROUND - 22], [x + 18, GROUND - 1], [x - 18, GROUND - 1]], 0.5, 3);
	const spiral = Array.from({ length: 22 }, (_, i): P => {
		const a = i * 0.62;
		const r = 1 + i * 0.32;
		return [x + 2 + Math.cos(a) * r * 1.3, GROUND - 30 + Math.sin(a) * r * 0.7];
	});
	draw(s, spiral, 0.9);
	for (const dx of [-9, 9]) draw(s, Array.from({ length: 6 }, (_, i): P => [x + dx + Math.sin(i * 1.3) * 1.6, GROUND - 18 - i * 2.6]), 0.7);
	return squash + inner(done(s, VIEW, []));
}

/** Frames on a grid of 240 x 250 cells: `rows[r][c]`. The page picks a cell with background-position. */
const grid = (rows: string[][]) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${240 * rows[0]!.length} ${250 * rows.length}">` +
	rows.map((row, r) => row.map((cell, c) => `<g transform="translate(0 ${r * 250})">${nest(cell, c * 240)}</g>`).join('')).join('') +
	'</svg>';

// Where each attack leaves from and lands on her.
const HEM: P = [HER.x - 8, HER.y + 18];
const SLEEVE: P = [HER.x - 14, HER.y - 8];
const ROBE: P = [HER.x - 12, HER.y + 10];

// The sword's slash: a pale crescent swept up off the blade onto her hem.
function slash(): string {
	const s = sheet(8101);
	const [x, y] = HEM;
	const outer = arc(x - 6, y + 6, 20, 16, 200, 330, 14);
	const under = arc(x - 4, y + 9, 15, 10, 330, 200, 14);
	const blade = [...outer, ...under];
	dab(s, blade, YELLOW);
	const marks = onAccent(s, () => loop(s, blade, 1.1));
	for (const off of [5, 10]) draw(s, arc(x - 6, y + 6 + off, 18, 14, 215, 300, 8), 0.7);
	return inner(done(s, VIEW, [], marks));
}

// A tiny star on her hem: the slash hit, and did nothing.
function slashHit(): string {
	const s = sheet(8111);
	const [x, y] = HEM;
	return inner(done(s, VIEW, [], spark(s, x, y, 6)));
}

const ARROW_DIR: P = [0.72, -0.69];

// The arrow, its head at her robe.
function arrowAt(s: Sheet, tip: P, dir: P, len = 24): void {
	const [tx, ty] = tip;
	const [ux, uy] = dir;
	const tail: P = [tx - ux * len, ty - uy * len];
	draw(s, [tail, tip], 1.7);
	const n: P = [-uy, ux];
	loop(s, [tip, [tx - ux * 6.5 + n[0] * 3.4, ty - uy * 6.5 + n[1] * 3.4], [tx - ux * 6.5 - n[0] * 3.4, ty - uy * 6.5 - n[1] * 3.4]], 1.3);
	for (const at of [0, 4])
		for (const side of [-1, 1]) draw(s, [[tail[0] + ux * (at + 5), tail[1] + uy * (at + 5)], [tail[0] + ux * at + n[0] * side * 4, tail[1] + uy * at + n[1] * side * 4]], 1.1);
}

function arrow(): string {
	const s = sheet(8201);
	arrowAt(s, ROBE, ARROW_DIR, 30);
	return inner(done(s, VIEW, []));
}

// The arrow bounces off her robe and tumbles, point down.
function arrowHit(): string {
	const s = sheet(8211);
	const marks = spark(s, ROBE[0], ROBE[1], 6);
	arrowAt(s, [ROBE[0] - 12, ROBE[1] + 30], [0.26, 0.97], 22);
	for (const r of [10, 14]) draw(s, arc(ROBE[0] - 9, ROBE[1] + 10, r, r, 120, 200, 6), 0.6);
	return inner(done(s, VIEW, [], marks));
}

// The wizard's spark: a small pink star with a trail of specks behind it.
function sparkShot(): string {
	const s = sheet(8301);
	const [x, y] = SLEEVE;
	const star = spikes(x, y, 2.8, 7, 5, -Math.PI / 2);
	dab(s, star, PINK);
	const marks = onAccent(s, () => loop(s, star, 1));
	for (const [d, r] of [[12, 1.6], [20, 1.2], [27, 0.9]] as const) loop(s, ellipse(x - d, y + d * 0.42, r, r, 8), 0.7);
	return inner(done(s, VIEW, [], marks));
}

// It fizzles on her sleeve: a puff of smoke.
function sparkHit(): string {
	const s = sheet(8311);
	const [x, y] = SLEEVE;
	const puff = [...arc(x - 3, y, 3.4, 3, 90, 300, 8), ...arc(x + 1.5, y - 3.4, 3.8, 3.4, 180, 360, 8), ...arc(x + 4.5, y + 0.5, 3, 3, 240, 450, 8)];
	loop(s, puff, 0.9);
	shade(s, puff, 0.9, 1.6);
	draw(s, [[x - 1, y - 8], [x, y - 11], [x - 1.5, y - 14]], 0.6);
	return inner(done(s, VIEW, []));
}

// Her charge: light gathering at the gem of her raised staff.
function charge(): string {
	const s = sheet(8401);
	const [gx, gy] = gemOf('raise', HER);
	const glow = spikes(gx, gy, 9, 14, 8);
	const core = ellipse(gx, gy, 6.5, 6.5, 14);
	dab(s, glow, YELLOW);
	dab(s, core, '#fff6d8');
	const marks = onAccent(s, () => {
		loop(s, glow, 1.1);
		loop(s, core, 0.9);
	});
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2 + 0.2;
		draw(s, [[gx + Math.cos(a) * 18, gy + Math.sin(a) * 18], [gx + Math.cos(a) * 24, gy + Math.sin(a) * 24]], 0.9);
	}
	return done(s, VIEW, [], marks);
}

// Her spell: a beam of light from the tipped staff's gem down onto one of them, rays and a bolt inside it, a flash at the gem and a burst where it lands.
function beam(kind: Kind): string {
	const s = sheet(8501);
	const [gx, gy] = gemOf('tip', HER);
	const tx = PARTY[kind];
	const steps = 12;
	const edge = (to: number, wob: number): P[] =>
		Array.from({ length: steps + 1 }, (_, i) => {
			const t = i / steps;
			return [gx + (to - gx) * t + Math.sin(i * 1.9 + wob) * 1.4 * t, gy + (GROUND + 1 - gy) * t];
		});
	const cone = [...edge(tx - 24, 0), ...edge(tx + 24, 2).reverse()];
	dab(s, cone, '#dcebf8');
	const core: P[] = [[gx - 2, gy + 2], [tx - 9, GROUND - 4], [tx + 9, GROUND - 4], [gx + 2, gy + 2]];
	dab(s, core, BLUE);
	const bolt = Array.from({ length: 9 }, (_, i): P => {
		const t = i / 8;
		return [gx + (tx - gx) * t + (i % 2 ? 3.5 : -3.5) * Math.sin(1 + t * 3), gy + (GROUND - 8 - gy) * t];
	});
	const flare = spikes(gx, gy, 6, 12, 8);
	const burst = spikes(tx, GROUND - 8, 10, 22, 9);
	dab(s, flare, YELLOW);
	dab(s, burst, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, cone, 1.3);
		loop(s, core, 0.9);
		draw(s, bolt, 1.6);
		loop(s, flare, 1);
		loop(s, burst, 1.3);
	});
	return inner(done(s, VIEW, [], marks));
}

// The impact on one of them: a burst on the ground and smoke rising.
function boom(kind: Kind): string {
	const s = sheet(8601);
	const x = PARTY[kind];
	const burst = spikes(x, GROUND - 14, 14, 30, 10);
	dab(s, burst, YELLOW);
	const marks = onAccent(s, () => loop(s, burst, 1.4));
	const puff = [...arc(x - 4, GROUND - 58, 5, 4.5, 90, 300, 8), ...arc(x + 2, GROUND - 63, 5.5, 5, 180, 360, 8), ...arc(x + 7, GROUND - 57, 4.5, 4.5, 240, 450, 8)];
	loop(s, puff, 0.9);
	shade(s, puff, 0.9, 1.8);
	for (const dx of [-26, -14, 14, 26]) draw(s, [[x + dx, GROUND - 2], [x + dx * 1.2, GROUND - 12], [x + dx * 1.1, GROUND - 18]], 0.8);
	return inner(done(s, VIEW, [], marks));
}

// Nobody left: dust kicked up at the left edge where the party ran off.
function gone(): string {
	const s = sheet(8701);
	for (const x of [10, 28, 46]) dust(s, x, GROUND, -1);
	for (const y of [GROUND - 30, GROUND - 19, GROUND - 8]) draw(s, [[2, y], [20, y]], 0.8);
	return done(s, VIEW, []);
}

// Her poses, left to right: still, ruffled, looking away, casting, yawning, waving, beaten.
const poses: MagePose[] = ['hover', 'ruffle', 'raise', 'tip', 'yawn', 'wave', 'beaten'];
write('if2-her', grid([poses.map((pose, i) => her(7501 + i * 50, pose))]));

// The party, one column each in the order her spell takes them out; rows: standing, knocked flat, attacking, running.
const order = ['hero', 'archer', 'mage'] as const;
const attack: Record<Kind, Pose> = { hero: 'swing', archer: 'lunge', mage: 'swing' };
const seeds = order.map((_, i) => 7801 + i * 100);
write(
	'if2-party',
	grid([
		order.map((kind, i) => body(kind, 'stand', seeds[i]!)),
		order.map((kind, i) => flat(kind, seeds[i]!)),
		order.map((kind, i) => body(kind, attack[kind], seeds[i]!)),
		order.map((kind, i) => body(kind, 'run', seeds[i]!, true)),
	]),
);

// Each one's attack in flight on top, its little mark on her below.
write('if2-shots', grid([[slash(), arrow(), sparkShot()], [slashHit(), arrowHit(), sparkHit()]]));
// Her beam onto each of them on top, where it lands below.
write('if2-spell', grid([order.map(beam), order.map(boom)]));
write('if2-charge', charge());
write('if2-gone', gone());

const pct = ([x, y]: P) => `${((x / 240) * 100).toFixed(1)}% ${((y / 250) * 100).toFixed(1)}%`;
console.log('raise gem', pct(gemOf('raise', HER)), 'tip gem', pct(gemOf('tip', HER)));
console.log('hem', HEM, 'robe', ROBE, 'sleeve', SLEEVE);
