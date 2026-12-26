// The tower defence take for the Page data "state in the address" round: the field with its path and six stone pads (160 x 100), a tower (24 x 32) and balloons (12 x 16 each: red, blue, a pop).
// Run from website/: node --experimental-strip-types scripts/example-art/data-search2-towers.ts
import { PINK, YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { seeded, wash } from '../../components/figures/ink/ink.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish } from './computed-chain-kit.ts';
import { frames, part } from './shared-kit.ts';

const SAND = '#ecd9ae';
const STONE = '#cfd0cc';
const RED = '#e9a08f';
const ROOF = '#e9a08f';

// The path's corners, in field units: in from the left, down, across, up and on to the gate.
export const PATH: P[] = [[-4, 30], [40, 30], [40, 70], [100, 70], [100, 30], [142, 30]];
export const PADS: Record<string, P> = { a: [22, 44], b: [53, 48], c: [86, 54], d: [70, 84], e: [113, 50], f: [124, 16] };

// A tight wash, so small parts keep their colour inside their outline.
const tint = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" opacity=".85" d="${wash(poly, s.seed++, 0.5, 0.8)}"/>`);

const normal = (a: P, b: P): P => {
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
	return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
};

// One edge of a band `half` wide either side of a polyline, mitred at the corners.
function edge(points: P[], half: number): P[] {
	return points.map((p, i) => {
		const n1 = normal(points[Math.max(0, i - 1)]!, points[Math.max(1, i)]!);
		const n2 = normal(points[Math.min(points.length - 2, i)]!, points[Math.min(points.length - 1, i + 1)]!);
		const [mx, my] = [n1[0] + n2[0], n1[1] + n2[1]];
		const len = Math.hypot(mx, my);
		const k = half / ((mx / len) * n1[0] + (my / len) * n1[1]);
		return [p[0] + (mx / len) * k, p[1] + (my / len) * k];
	});
}
const ribbon = (points: P[], half: number): P[] => [...edge(points, half), ...edge(points, -half).reverse()];

function field(): string {
	const s = sheet(47101);
	let marks = '';
	const road = ribbon(PATH, 6);
	s.wash += `<path fill="${SAND}" d="M${road.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z"/>`;
	draw(s, edge(PATH, 6), 1.3);
	draw(s, edge(PATH, -6), 1.3);
	const rnd = seeded(47111);
	for (let k = 0; k < 40; k++) {
		const i = Math.floor(rnd() * (PATH.length - 1));
		const t = rnd();
		const [a, b] = [PATH[i]!, PATH[i + 1]!];
		dot(s, a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 7, a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * 7, 0.35);
	}
	// Grass tufts, away from the path and the pads.
	for (let k = 0; k < 46; k++) {
		const [x, y] = [4 + rnd() * 152, 6 + rnd() * 90];
		const nearPath = PATH.slice(1).some((b, i) => {
			const a = PATH[i]!;
			const [minX, maxX, minY, maxY] = [Math.min(a[0], b[0]) - 10, Math.max(a[0], b[0]) + 10, Math.min(a[1], b[1]) - 10, Math.max(a[1], b[1]) + 10];
			return x > minX && x < maxX && y > minY && y < maxY;
		});
		const nearPad = Object.values(PADS).some(([px, py]) => Math.hypot(px - x, py - y) < 12);
		if (nearPath || nearPad || x > 138) continue;
		for (const [dx, dy] of [[-1.4, -3], [0, -4], [1.5, -2.8]]) draw(s, [[x, y], [x + dx, y + dy]], 0.7);
	}
	// Two round trees, seen from above: a leafy crown and its shadow.
	for (const [x, y, r] of [[14, 70, 9], [72, 14, 8]] as const) {
		const crown: P[] = Array.from({ length: 28 }, (_, k) => {
			const a = (k / 28) * Math.PI * 2;
			const bump = r + Math.cos(a * 7) * 1.1;
			return [x + Math.cos(a) * bump, y + Math.sin(a) * bump * 0.92];
		});
		shade(s, ellipse(x + 3, y + 3, r, r * 0.8, 16), -0.8, 2);
		marks += part(s, () => {
			tint(s, crown, GREEN);
			loop(s, crown, 1.3);
			for (const [dx, dy] of [[-3, -2], [3, 1], [-1, 4]]) draw(s, arc(x + dx, y + dy, 1.8, 1.2, 160, 380, 6), 0.6);
		});
	}
	// The stone pads.
	for (const [px, py] of Object.values(PADS)) {
		const pad = ellipse(px, py, 9, 5.2, 22);
		marks += part(s, () => {
			tint(s, pad, STONE);
			loop(s, pad, 1.3);
			draw(s, arc(px, py, 6, 3.3, 200, 330, 8), 0.6);
			dot(s, px + 4, py + 1.5, 0.5);
		});
	}
	// The castle gate the balloons are after.
	const wall = box(138, 12, 160, 50);
	marks += part(s, () => {
		tint(s, wall, STONE);
		loop(s, wall, 1.5);
		for (const x of [138, 145, 152]) loop(s, box(x, 7, x + 4, 12), 1);
		const gate: P[] = [[141, 50], [141, 36], ...arc(147, 36, 6, 6, 180, 360, 10), [153, 50]];
		tint(s, gate, '#a87a4f');
		loop(s, gate, 1.2);
		for (const y of [16, 24]) for (const x of [142, 150]) draw(s, [[x, y], [x + 4, y]], 0.6);
		const flag: P[] = [[150, -1], [158, 1.5], [150, 4]];
		tint(s, flag, PINK);
		loop(s, flag, 0.8);
	});
	draw(s, [[150, 7], [150, -1]], 0.9);
	shade(s, box(138, 50, 160, 54), -0.5, 2.5);
	return finish(s, '0 0 160 100', [], marks);
}

function tower(): string {
	const s = sheet(47201);
	const marks = part(s, () => {
		const body: P[] = [[6, 31], [7, 12], [17, 12], [18, 31]];
		tint(s, body, STONE);
		loop(s, body, 1.3);
		for (const y of [17, 22, 27]) draw(s, [[7, y], [17.5, y + 0.2]], 0.5);
		draw(s, [[12, 12], [12, 17]], 0.5);
		draw(s, [[10, 22], [10, 27]], 0.5);
		draw(s, [[14, 27], [14, 31]], 0.5);
		const roof: P[] = [[3, 13], [12, 2], [21, 13]];
		tint(s, roof, ROOF);
		loop(s, roof, 1.3);
		const door = [...arc(12, 27, 2.6, 2.6, 180, 360, 6), [14.6, 31], [9.4, 31]] as P[];
		tint(s, door, '#a87a4f');
		loop(s, door, 0.9);
		// The crossbow at the window.
		loop(s, roundRect(9.5, 14.5, 14.5, 19.5, 1), 0.9);
		draw(s, [[8.5, 16.5], [15.5, 16.5]], 0.9);
	});
	draw(s, [[12, 2], [12, -1]], 0.8);
	const flag: P[] = [[12, -1], [16, 0.2], [12, 1.4]];
	return finish(s, '0 -2 24 34', [], marks + part(s, () => { tint(s, flag, YELLOW); loop(s, flag, 0.6); }));
}

const balloons = frames(47301, 12, 16, 3, (s, x, i) => {
	if (i === 2) {
		// The pop: a burst of lines and two scraps.
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * Math.PI * 2 + 0.3;
			draw(s, [[x + 6 + Math.cos(a) * 2.5, 6 + Math.sin(a) * 2.5], [x + 6 + Math.cos(a) * 5.5, 6 + Math.sin(a) * 5.5]], 0.8);
		}
		return part(s, () => {
			for (const [dx, dy] of [[-3, 10], [3, 11]] as const) {
				const scrap: P[] = [[x + 6 + dx, dy], [x + 7.5 + dx, dy + 1], [x + 6.5 + dx, dy + 2.4]];
				tint(s, scrap, RED);
				loop(s, scrap, 0.5);
			}
		});
	}
	const skin = ellipse(x + 6, 6, 4.6, 5.4, 18);
	const marks = part(s, () => {
		tint(s, skin, i === 0 ? RED : BLUE);
		loop(s, skin, 1);
		draw(s, arc(x + 4.6, 4.4, 1.6, 2, 200, 280, 4), 0.6);
		loop(s, [[x + 5.2, 11.6], [x + 6.8, 11.6], [x + 6, 12.6]], 0.6);
	});
	draw(s, [[x + 6, 12.6], [x + 5.2, 14], [x + 6.6, 15.6]], 0.6);
	return marks;
});

write('data-search2-field', field());
write('data-search2-tower', tower());
write('data-search2-balloons', balloons);
