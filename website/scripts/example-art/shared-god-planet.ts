// The pocket planet for the Shared "god game" round: space with a sun on the left, a small round planet with a house, a tree and a pond, the night side's hatching, shooting stars, a flare and the people in nightcaps.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-god-planet.ts
import { write, sheet, shade } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { BLUE, GREEN, LILAC, MINT, RED, YELLOW, arc, dot, draw, ellipse, fill, finish, folkSheet, loop, part } from './shared-god-kit.ts';

// Space, 160 x 120: chalk stars; the sun sits half off the left edge at (6, 60).
{
	const s = sheet(74001);
	for (const [x, y, r] of [[40, 14, 0.7], [62, 8, 0.5], [118, 12, 0.8], [146, 30, 0.5], [134, 96, 0.7], [152, 70, 0.6], [104, 110, 0.5], [30, 104, 0.6], [44, 90, 0.4], [150, 108, 0.5], [92, 6, 0.4]] as const) dot(s, x, y, r);
	for (const [x, y] of [[124, 48], [36, 30], [140, 116]] as P[]) {
		draw(s, [[x - 2.4, y], [x + 2.4, y]], 0.6);
		draw(s, [[x, y - 2.4], [x, y + 2.4]], 0.6);
	}
	write('shared-god-orb-space', finish(s, '0 0 160 120', []));
}

// The sun, 40 x 40 around its centre, and its flare: longer rays, the same size.
for (const flare of [false, true]) {
	const s = sheet(flare ? 74151 : 74101);
	const disc = ellipse(20, 20, 11, 11, 28);
	const marks = part(s, () => {
		fill(s, disc, YELLOW);
		loop(s, disc, 0.9);
	});
	for (let i = 0; i < 12; i++) {
		const angle = (i * Math.PI) / 6;
		const reach = flare ? (i % 2 ? 19 : 17) : 15;
		draw(s, [[20 + Math.cos(angle) * 13.5, 20 + Math.sin(angle) * 13.5], [20 + Math.cos(angle) * reach, 20 + Math.sin(angle) * reach]], flare ? 1 : 0.7);
	}
	write(flare ? 'shared-god-orb-flare' : 'shared-god-orb-sun', finish(s, '0 0 40 40', [], marks));
}

// The planet, 104 x 104 around its centre at (40, 40) of a -12 offset box, radius 34, with a house, a tree, a pond and a flag on its surface.
{
	const s = sheet(74201);
	const c = 40;
	const at = (deg: number, r: number): P => [c + Math.sin((deg * Math.PI) / 180) * r, c - Math.cos((deg * Math.PI) / 180) * r];
	const ball = ellipse(c, c, 34, 34, 48);
	const marks = part(s, () => {
		fill(s, ball, MINT);
		loop(s, ball, 1.1);
		for (const [deg, r, rx, ry] of [[200, 18, 6, 3], [110, 14, 4, 2.4], [320, 20, 5, 2.6]] as const) {
			const [x, y] = at(deg, r);
			const patch = ellipse(x, y, rx, ry, 12);
			fill(s, patch, GREEN);
			loop(s, patch, 0.5);
		}
		// Things standing on the surface, each drawn upright then turned to its spot.
		const stand = (deg: number, shapes: (s: typeof sheet extends never ? never : ReturnType<typeof sheet>) => string) => {
			const inner = sheet(s.seed++);
			const drawn = shapes(inner);
			const [x, y] = at(deg, 34);
			return `<g transform="translate(${x} ${y}) rotate(${deg})">${drawn}</g>`;
		};
		void stand;
	});
	const things: string[] = [];
	const upright = (deg: number, paint: (t: ReturnType<typeof sheet>) => void) => {
		const t = sheet(74300 + deg);
		const ink = part(t, () => paint(t));
		const [x, y] = at(deg, 33.6);
		things.push(`<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg})"><path class="h" d="${t.hatch}"/>${t.wash}<path class="i" d="${t.ink}"/>${ink}</g>`);
	};
	// The house, at the top.
	upright(0, (t) => {
		const wall: P[] = [[-5, 0.6], [-5, -8], [5, -8], [5, 0.6]];
		fill(t, wall, YELLOW);
		loop(t, wall, 0.7);
		const roof: P[] = [[-6.6, -7.4], [0, -13], [6.6, -7.4]];
		fill(t, roof, RED);
		loop(t, roof, 0.7);
		const door: P[] = [[-1.4, 0.6], [-1.4, -4], [1.6, -4], [1.6, 0.6]];
		fill(t, door, LILAC);
		loop(t, door, 0.5);
	});
	// The tree, at 120 degrees.
	upright(120, (t) => {
		const trunk: P[] = [[-1, 0.6], [-1, -7], [1, -7], [1, 0.6]];
		fill(t, trunk, '#c9a477');
		loop(t, trunk, 0.5);
		const top = ellipse(0, -11, 5.6, 5, 16);
		fill(t, top, GREEN);
		loop(t, top, 0.7);
	});
	// The pond, at the bottom, lying in the ground.
	upright(180, (t) => {
		const pond = ellipse(0, 1.4, 6, 1.8, 14);
		fill(t, pond, BLUE);
		loop(t, pond, 0.5);
	});
	// A flag, at 240 degrees.
	upright(240, (t) => {
		const pole: P[] = [[-0.5, 0.6], [-0.5, -11.4], [0.5, -11.4], [0.5, 0.6]];
		fill(t, pole, '#c9a477');
		loop(t, pole, 0.4);
		const flag: P[] = [[0, -11], [6, -9.4], [0, -7.4]];
		fill(t, flag, RED);
		loop(t, flag, 0.5);
	});
	// Dots of ground texture.
	for (const [deg, r] of [[60, 26], [250, 24], [180, 28], [350, 10], [90, 28]] as const) {
		const [x, y] = at(deg, r);
		dot(s, x, y, 0.5);
	}
	const svg = finish(s, '-12 -12 104 104', [], marks);
	write('shared-god-orb-ball', svg.replace('</svg>', `${things.join('')}</svg>`).replaceAll('class="i"', 'class="oa"').replaceAll('class="h"', 'class="oah"'));
}

// The night side: hatching over the right half of the planet, 80 x 80, kept in dark ink.
{
	const s = sheet(74501);
	const marks = part(s, () => {
		shade(s, [...arc(40, 40, 33, 33, -90, 90, 20)], -0.9, 2.2);
		draw(s, arc(40, 40, 33.6, 33.6, -86, 86, 20), 0.4);
	});
	write('shared-god-orb-night', finish(s, '0 0 80 80', [], marks));
}

// A shooting star, 30 x 10: a star and its trail.
{
	const s = sheet(74601);
	const marks = part(s, () => {
		const points = Array.from({ length: 10 }, (_, i) => {
			const r = i % 2 ? 1.6 : 3.6;
			const angle = (i * Math.PI) / 5 - Math.PI / 2;
			return [25 + Math.cos(angle) * r, 5 + Math.sin(angle) * r] as P;
		});
		fill(s, points, YELLOW);
		loop(s, points, 0.5);
	});
	for (const [dy, len] of [[-1.6, 18], [0, 22], [1.6, 16]] as const) draw(s, [[22 - len, 5 + dy * 1.4], [21, 5 + dy * 0.6]], 0.5);
	write('shared-god-orb-star', finish(s, '0 0 30 10', [], marks));
}

write('shared-god-orb-folk', folkSheet(74701, ['stand', 'asleep', 'cheer', 'duck'], 6, 'nightcap'));
