// The tower defence for the Links in-place round: a meadow map with a winding road, three towers standing, the gate at the end, the grumps that walk it, the shots, and the build panel's tower cards.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { road, standing } from '../../components/figures/links-inplace2-towers/road.ts';

const TAN = '#ecd3a0';
const WOOD = '#d9a86c';
const STONE = '#c9c2b4';
const PURPLE = '#c3a6e6';
const ICE = '#a9dcef';

const marks: string[] = [];
const accent = (s: Sheet, fill: string, poly: P[], ink: () => void) => {
	dab(s, poly, fill);
	marks.push(onAccent(s, ink));
};
const takeMarks = () => marks.splice(0).join('');

function tuft(s: Sheet, x: number, y: number) {
	for (const [dx, dy] of [[-2.5, -5], [0, -7], [2.5, -4.5]]) draw(s, [[x, y], [x + dx, y + dy]], 0.8);
}

function tree(s: Sheet, x: number, y: number, r: number) {
	const crown = ellipse(x, y - r - 6, r, r * 0.9, 22);
	accent(s, GREEN, crown, () => {
		loop(s, crown, 1.4);
		draw(s, arc(x - r * 0.25, y - r - 8, r * 0.45, r * 0.35, 200, 300, 6), 0.8);
		shade(s, arc(x, y - r - 6, r * 0.9, r * 0.8, -40, 100, 10).concat([[x + 2, y - r]]), -0.9, 2);
	});
	draw(s, [[x - 1.5, y - 6], [x - 1.5, y]], 1.3);
	draw(s, [[x + 1.5, y - 6], [x + 1.6, y]], 1.3);
	draw(s, arc(x, y + 1, r * 0.8, 2, 0, 180, 8), 0.7);
}

function pine(s: Sheet, x: number, y: number, h: number) {
	const body: P[] = [[x, y - h], [x + h * 0.32, y - h * 0.45], [x + h * 0.2, y - h * 0.45], [x + h * 0.42, y - 4], [x - h * 0.42, y - 4], [x - h * 0.2, y - h * 0.45], [x - h * 0.32, y - h * 0.45]];
	accent(s, GREEN, body, () => {
		loop(s, body, 1.3);
		shade(s, [[x, y - h + 3], [x + h * 0.38, y - 5], [x + 2, y - 5]], -0.9, 1.8);
	});
	draw(s, [[x, y - 4], [x, y]], 1.4);
}

function rock(s: Sheet, x: number, y: number, r: number) {
	const body: P[] = [[x - r, y], [x - r * 0.8, y - r * 0.7], [x - r * 0.1, y - r], [x + r * 0.8, y - r * 0.6], [x + r, y]];
	accent(s, STONE, body, () => {
		loop(s, body, 1.2);
		shade(s, [[x + r * 0.1, y - r * 0.8], [x + r * 0.8, y - r * 0.5], [x + r, y], [x + r * 0.2, y]], -0.9, 1.6);
	});
}

// A tower drawn standing on (x, y); k scales it. Each returns its pastel outline for the paper under it.
const towers = [
	// Lookout: a wooden post on four legs.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const roof: P[] = [at(-13, -34), at(0, -44), at(13, -34)];
		const deck: P[] = [at(-11, -34), at(11, -34), at(11, -26), at(-11, -26)];
		accent(s, WOOD, deck, () => {
			loop(s, deck, 1.3);
			for (const dx of [-5, 0, 5]) draw(s, [at(dx, -34), at(dx, -26)], 0.7);
		});
		accent(s, RED, roof, () => loop(s, roof, 1.3));
		for (const [a, b] of [[-9, -12], [9, 12], [-4, -5], [4, 5]]) draw(s, [at(a, -26), at(b, 0)], 1.2);
		draw(s, [at(-10, -14), at(10, -14)], 0.9);
		draw(s, [at(-10, -14), at(5, -2)], 0.7);
		draw(s, [at(10, -14), at(-5, -2)], 0.7);
		draw(s, arc(at(7, -38)[0], at(7, -38)[1], 3 * k, 7 * k, -70, 70, 8), 1);
		draw(s, [at(8, -45), at(8, -31)], 0.6);
	},
	// Longbow loft: a tall wooden tower with a pennant.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const body: P[] = [at(-9, 0), at(-7, -38), at(7, -38), at(9, 0)];
		const cap: P[] = [at(-12, -38), at(12, -38), at(12, -45), at(-12, -45)];
		accent(s, WOOD, body, () => {
			loop(s, body, 1.3);
			for (let dy = -6; dy > -38; dy -= 7) draw(s, [at(-8, dy), at(8, dy)], 0.6);
			draw(s, arc(at(0, -24)[0], at(0, -24)[1], 3 * k, 4 * k, 180, 360, 8), 0.9);
		});
		accent(s, WOOD, cap, () => {
			loop(s, cap, 1.3);
			for (const dx of [-6, 0, 6]) draw(s, [at(dx, -45), at(dx, -48)], 1.1);
		});
		draw(s, [at(0, -48), at(0, -56)], 1);
		const flag: P[] = [at(0, -56), at(10, -53), at(0, -50)];
		accent(s, PINK, flag, () => loop(s, flag, 1));
	},
	// Volley keep: a round stone keep with three bows on the wall.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const body: P[] = [at(-13, 0), at(-12, -32), at(12, -32), at(13, 0)];
		const top: P[] = [at(-15, -32), at(-15, -40), at(-9, -40), at(-9, -36), at(-3, -36), at(-3, -40), at(3, -40), at(3, -36), at(9, -36), at(9, -40), at(15, -40), at(15, -32)];
		accent(s, STONE, body, () => {
			loop(s, body, 1.4);
			for (const [dy, off] of [[-8, 0], [-16, 4], [-24, 0]]) for (const dx of [-8, 0, 8]) draw(s, [at(dx + off - 3, dy), at(dx + off + 3, dy)], 0.7);
			draw(s, arc(at(0, 0)[0], at(0, 0)[1], 4 * k, 7 * k, 180, 360, 8), 1.1);
		});
		accent(s, STONE, top, () => loop(s, top, 1.3));
		for (const dx of [-9, 0, 9]) draw(s, arc(at(dx, -44)[0], at(dx, -44)[1], 2.5 * k, 5 * k, -80, 80, 8), 0.9);
	},
	// Mortar pit: sandbags round a squat tube.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const tube: P[] = [at(-6, -10), at(-9, -26), at(5, -30), at(8, -12)];
		accent(s, '#8b8f99', tube, () => {
			loop(s, tube, 1.4);
			loop(s, ellipse(at(-2, -28)[0], at(-2, -28)[1], 7 * k, 2.6 * k, 14), 1.1);
			shade(s, [at(1, -26), at(5, -29), at(8, -12), at(3, -11)], -0.9, 1.4);
		});
		for (const dx of [-14, -5, 5, 14]) {
			const bag = ellipse(at(dx, -5)[0], at(dx, -5)[1], 6 * k, 4.5 * k, 14);
			accent(s, TAN, bag, () => {
				loop(s, bag, 1.2);
				draw(s, [at(dx - 2, -6), at(dx + 2, -6)], 0.6);
			});
		}
	},
	// Twin barrels: a stone block with two cannons.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const base: P[] = [at(-14, 0), at(-14, -18), at(14, -18), at(14, 0)];
		accent(s, STONE, base, () => {
			loop(s, base, 1.4);
			draw(s, [at(-14, -9), at(14, -9)], 0.7);
			for (const dx of [-7, 7]) draw(s, [at(dx, -18), at(dx, -9)], 0.6);
		});
		for (const side of [-1, 1]) {
			const barrel: P[] = [at(side * 4, -18), at(side * 6, -36), at(side * 12, -35), at(side * 11, -18)];
			accent(s, '#8b8f99', barrel, () => {
				loop(s, barrel, 1.3);
				loop(s, ellipse(at(side * 9, -36)[0], at(side * 9, -36)[1], 3.6 * k, 1.6 * k, 12), 1);
			});
		}
	},
	// The Grumbler: a huge cannon on wheels with a scowl.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const barrel: P[] = [at(-16, -14), at(-6, -40), at(10, -38), at(12, -14)];
		accent(s, '#8b8f99', barrel, () => {
			loop(s, barrel, 1.6);
			loop(s, ellipse(at(2, -40)[0], at(2, -40)[1], 9 * k, 3 * k, 16), 1.2);
			draw(s, [at(-7, -26), at(-2, -24)], 1.3);
			draw(s, [at(7, -24), at(2, -23)], 1.3);
			dot(s, at(-4, -22)[0], at(-4, -22)[1], 1.2);
			dot(s, at(4, -21)[0], at(4, -21)[1], 1.2);
			draw(s, arc(at(0, -14)[0], at(0, -14)[1], 4 * k, 2 * k, 200, 340, 6), 1.1);
		});
		for (const dx of [-12, 12]) {
			const wheel = ellipse(at(dx, -8)[0], at(dx, -8)[1], 8 * k, 8 * k, 20);
			accent(s, WOOD, wheel, () => {
				loop(s, wheel, 1.4);
				for (const a of [0, 60, 120]) draw(s, arc(at(dx, -8)[0], at(dx, -8)[1], 7 * k, 7 * k, a, a + 180, 1), 0.7);
			});
		}
	},
	// Spark spire: a thin tower with a purple cap and a glowing orb.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const body: P[] = [at(-8, 0), at(-5, -30), at(5, -30), at(8, 0)];
		const cap: P[] = [at(-10, -30), at(0, -46), at(10, -30)];
		accent(s, STONE, body, () => {
			loop(s, body, 1.3);
			draw(s, arc(at(0, -14)[0], at(0, -14)[1], 2.5 * k, 4 * k, 180, 360, 8), 0.9);
			draw(s, arc(at(0, 0)[0], at(0, 0)[1], 3 * k, 6 * k, 180, 360, 8), 1);
		});
		accent(s, PURPLE, cap, () => loop(s, cap, 1.3));
		const orb = ellipse(at(0, -51)[0], at(0, -51)[1], 4 * k, 4 * k, 14);
		accent(s, YELLOW, orb, () => loop(s, orb, 1.1));
		for (const a of [200, 250, 290, 340]) draw(s, arc(at(0, -51)[0], at(0, -51)[1], 7 * k, 7 * k, a, a + 12, 1), 0.8);
	},
	// Frost bell: an ice crystal on a stone plinth.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const plinth: P[] = [at(-12, 0), at(-10, -10), at(10, -10), at(12, 0)];
		const crystal: P[] = [at(0, -46), at(9, -30), at(5, -10), at(-5, -10), at(-9, -30)];
		accent(s, STONE, plinth, () => loop(s, plinth, 1.3));
		accent(s, ICE, crystal, () => {
			loop(s, crystal, 1.3);
			draw(s, [at(0, -46), at(0, -10)], 0.7);
			draw(s, [at(-9, -30), at(9, -30)], 0.7);
			shade(s, [at(0, -44), at(8, -30), at(4, -11), at(0, -11)], -0.9, 1.6);
		});
		for (const [dx, dy] of [[-14, -38], [14, -24], [-13, -18]]) {
			draw(s, [at(dx - 2.5, dy), at(dx + 2.5, dy)], 0.7);
			draw(s, [at(dx, dy - 2.5), at(dx, dy + 2.5)], 0.7);
		}
	},
	// Storm orb: a tall spire, a big orb, lightning.
	(s: Sheet, x: number, y: number, k: number) => {
		const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
		const body: P[] = [at(-10, 0), at(-3, -32), at(3, -32), at(10, 0)];
		accent(s, PURPLE, body, () => {
			loop(s, body, 1.4);
			for (const dy of [-8, -16, -24]) draw(s, [at(-8 + -dy * 0.2, dy), at(8 - -dy * 0.2, dy)], 0.6);
		});
		const orb = ellipse(at(0, -42)[0], at(0, -42)[1], 9 * k, 9 * k, 22);
		accent(s, BLUE, orb, () => {
			loop(s, orb, 1.4);
			draw(s, [at(-3, -48), at(1, -43), at(-2, -41), at(3, -36)], 1);
		});
		draw(s, [at(-12, -50), at(-16, -44), at(-13, -43), at(-18, -36)], 1);
		draw(s, [at(12, -50), at(16, -45), at(13, -44), at(18, -38)], 1);
	},
];

const ROAD_HALF = 8;

function roadBand(): P[] {
	const normal = (i: number): P => {
		const [a, b] = [road[Math.max(0, i - 1)], road[Math.min(road.length - 1, i + 1)]];
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
		return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
	};
	const left = road.map(([x, y], i): P => [x + normal(i)[0] * ROAD_HALF, y + normal(i)[1] * ROAD_HALF]);
	const right = road.map(([x, y], i): P => [x - normal(i)[0] * ROAD_HALF, y - normal(i)[1] * ROAD_HALF]);
	return [...left, ...right.reverse()];
}

function map(): string {
	const s = sheet(7301);
	const band = roadBand();
	const half = band.length / 2;
	dab(s, band, TAN);
	marks.push(onAccent(s, () => {
		draw(s, band.slice(0, half), 1.5);
		draw(s, band.slice(half), 1.5);
		road.forEach(([x, y], i) => {
			if (i % 6 === 2 && x > 0 && x < 280) draw(s, [[x - 2, y + 1], [x + 2, y - 0.5]], 0.7);
		});
	}));

	// The castle the road ends at: two towers, a wall and the gate.
	const wall: P[] = [[266, 170], [266, 126], [310, 126], [310, 170]];
	accent(s, STONE, wall, () => {
		loop(s, wall, 1.5);
		for (const [y, off] of [[136, 0], [146, 4], [160, 0]] as const) for (const x of [276, 300]) draw(s, [[x + off - 3, y], [x + off + 3, y]], 0.7);
		const gate: P[] = [[278, 170], [278, 154], ...arc(288, 154, 10, 10, 180, 360, 10), [298, 170]];
		draw(s, gate, 1.4);
		shade(s, gate, -0.9, 1.3);
	});
	for (const x of [256, 302]) {
		const keep: P[] = [[x, 170], [x, 116], [x + 14, 116], [x + 14, 170]];
		const top: P[] = [[x - 2, 116], [x - 2, 108], [x + 3, 108], [x + 3, 112], [x + 7, 112], [x + 7, 108], [x + 11, 108], [x + 11, 112], [x + 16, 112], [x + 16, 116]];
		accent(s, STONE, keep, () => {
			loop(s, keep, 1.5);
			draw(s, arc(x + 7, 132, 2.5, 4, 180, 360, 8), 1);
			shade(s, [[x + 9, 117], [x + 14, 117], [x + 14, 169], [x + 9, 169]], -0.9, 2);
		});
		accent(s, STONE, top, () => loop(s, top, 1.3));
	}
	draw(s, [[309, 108], [309, 86]], 1.1);
	const flag: P[] = [[309, 86], [296, 90], [309, 94]];
	accent(s, RED, flag, () => loop(s, flag, 1.1));
	// The banner the lives are shown on.
	const banner: P[] = [[252, 82], [294, 82], [290, 90], [294, 98], [252, 98], [256, 90]];
	accent(s, PINK, banner, () => loop(s, banner, 1.2));

	// The sign the wave number is shown on.
	const sign: P[] = [[6, 6], [62, 6], [62, 22], [6, 22]];
	accent(s, WOOD, sign, () => {
		loop(s, sign, 1.4);
		draw(s, [[8, 18.5], [60, 18.5]], 0.5);
	});
	draw(s, [[16, 22], [16, 30]], 1.2);
	draw(s, [[52, 22], [52, 30]], 1.2);

	// The pond.
	const pond = ellipse(186, 178, 26, 10, 26);
	accent(s, BLUE, pond, () => {
		loop(s, pond, 1.4);
		for (const [x, y] of [[176, 176], [194, 181]] as P[]) draw(s, [[x - 5, y], [x - 2, y - 1.5], [x + 1, y], [x + 4, y - 1.5]], 0.7);
	});
	for (const x of [158, 166]) draw(s, [[x, 178], [x - 1, 166], [x - 2, 162]], 0.9);

	for (const [x, y, r] of [[102, 46, 9], [134, 34, 8], [24, 128, 8], [254, 30, 9], [300, 52, 8], [138, 190, 7]] as const) tree(s, x, y, r);
	for (const [x, y, h] of [[84, 22, 22], [178, 26, 20], [286, 26, 24], [16, 186, 22], [38, 176, 18], [234, 186, 20]] as const) pine(s, x, y, h);
	for (const [x, y, r] of [[48, 62, 4], [196, 122, 5], [112, 76, 3.5], [248, 52, 4], [8, 70, 4]] as const) rock(s, x, y, r);
	for (const [x, y] of [[20, 52], [58, 136], [100, 104], [140, 72], [176, 98], [216, 146], [246, 98], [30, 92], [212, 30], [120, 18], [152, 154]] as P[]) tuft(s, x, y);
	for (const [x, y, c] of [[36, 108, YELLOW], [96, 92, PINK], [166, 132, YELLOW], [222, 122, PINK], [148, 46, YELLOW], [60, 32, PINK]] as const) {
		const petal = ellipse(x, y, 2, 2, 8);
		accent(s, c, petal, () => loop(s, petal, 0.8));
	}

	const draws = [towers[0], towers[3], towers[6]];
	standing.forEach((tower, i) => draws[i](s, tower.x, tower.y, 0.8));

	return finish(s, '0 0 320 200', [box(0, 0, 320, 200)], takeMarks());
}

// The tower cards: nine towers and a coin, each in a 48 x 60 cell.
function cards(): string {
	const s = sheet(7401);
	towers.forEach((drawTower, i) => drawTower(s, i * 48 + 24, 56, 0.95));
	const coin = ellipse(9 * 48 + 24, 30, 12, 12, 24);
	accent(s, YELLOW, coin, () => {
		loop(s, coin, 1.4);
		loop(s, ellipse(9 * 48 + 24, 30, 8, 8, 18), 0.8);
		draw(s, [[9 * 48 + 22, 25], [9 * 48 + 26, 25], [9 * 48 + 24, 35]], 1);
	});
	return finish(s, '0 0 480 60', [], takeMarks());
}

// A range ring, dashed, drawn under a picked tower.
function ring(): string {
	const s = sheet(7501);
	const disc = ellipse(50, 23, 46, 19, 48);
	dab(s, disc, YELLOW);
	const edge = ellipse(50, 23, 46, 19, 72);
	const dashes = onAccent(s, () => {
		for (let i = 0; i < 72; i += 4) draw(s, edge.slice(i, i + 3), 1.4);
	});
	return finish(s, '0 0 100 46', [], dashes).replace('opacity=".85"', 'opacity=".45"');
}

// A grump: a round fuzzy creature with feet and a scowl.
function grump(fill: string, seed: number): string {
	const s = sheet(seed);
	const fuzz = Array.from({ length: 22 }, (_, i): P => {
		const a = (i / 22) * Math.PI * 2;
		const r = i % 2 ? 8.5 : 7;
		return [12 + Math.cos(a) * r, 11 + Math.sin(a) * r];
	});
	accent(s, fill, fuzz, () => {
		loop(s, fuzz, 1.1);
		draw(s, [[7.5, 8], [10.5, 9.5]], 1.1);
		draw(s, [[16.5, 8], [13.5, 9.5]], 1.1);
		dot(s, 9.5, 11, 1);
		dot(s, 14.5, 11, 1);
		draw(s, arc(12, 16, 2.5, 1.2, 200, 340, 6), 0.9);
	});
	for (const x of [8, 16]) draw(s, [[x, 18], [x - 1, 21.5], [x + 1.5, 21.5]], 1.1);
	return finish(s, '0 0 24 24', [], takeMarks());
}

function arrow(): string {
	const s = sheet(7601);
	draw(s, [[1, 10], [15, 10]], 1.2);
	const head: P[] = [[13, 6.5], [19.5, 10], [13, 13.5]];
	accent(s, '#8b8f99', head, () => loop(s, head, 1));
	for (const x of [0.5, 3.5]) {
		draw(s, [[x + 3, 10], [x, 7]], 0.9);
		draw(s, [[x + 3, 10], [x, 13]], 0.9);
	}
	return finish(s, '0 0 20 20', [], takeMarks());
}

function ball(): string {
	const s = sheet(7651);
	const body = ellipse(10, 10, 4.5, 4.5, 16);
	accent(s, '#5d5a54', body, () => {
		loop(s, body, 1.2);
		draw(s, arc(9, 9, 2, 2, 200, 280, 4), 0.8);
	});
	for (const [x, y] of [[2, 12], [4, 15]] as P[]) draw(s, [[x, y], [x + 2, y - 1]], 0.7);
	return finish(s, '0 0 20 20', [], takeMarks());
}

function bolt(): string {
	const s = sheet(7701);
	const star: P[] = Array.from({ length: 10 }, (_, i): P => {
		const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
		const r = i % 2 ? 3.2 : 8;
		return [10 + Math.cos(a) * r, 10 + Math.sin(a) * r];
	});
	accent(s, PURPLE, star, () => loop(s, star, 1.1));
	return finish(s, '0 0 20 20', [], takeMarks());
}

function burst(): string {
	const s = sheet(7751);
	const star: P[] = Array.from({ length: 16 }, (_, i): P => {
		const a = (i / 16) * Math.PI * 2;
		const r = i % 2 ? 4 : 10;
		return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r];
	});
	accent(s, YELLOW, star, () => loop(s, star, 1.1));
	return finish(s, '0 0 24 24', [], takeMarks());
}

function puff(): string {
	const s = sheet(7801);
	for (const [x, y, r] of [[12, 13, 6], [7, 10, 4.5], [17, 9, 4.5], [12, 6, 4]] as const) loop(s, ellipse(x, y, r, r * 0.9, 14), 1.1);
	for (const [x, y] of [[3, 3], [21, 3], [2, 19], [22, 19]] as P[]) dot(s, x, y, 0.9);
	return finish(s, '0 0 24 24', []);
}

write('links-inplace2-towers-map', map());
write('links-inplace2-towers-cards', cards());
write('links-inplace2-towers-ring', ring());
write('links-inplace2-towers-grump-pink', grump(PINK, 7901));
write('links-inplace2-towers-grump-blue', grump(BLUE, 7931));
write('links-inplace2-towers-grump-yellow', grump(YELLOW, 7961));
write('links-inplace2-towers-arrow', arrow());
write('links-inplace2-towers-ball', ball());
write('links-inplace2-towers-bolt', bolt());
write('links-inplace2-towers-burst', burst());
write('links-inplace2-towers-puff', puff());
