// The Editor setup "your editor checks as you type" demo: a balloon tower defence on a meadow, the towers you type, and what they fire.
// Run from website/: node --experimental-strip-types scripts/example-art/editor-setup-pane-meadow.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, part } from './shared-kit.ts';
import { fill, BARK, GHOST, NUT, SAND } from './shared-god-kit.ts';

const WATER = '#bfe0ee';
const LEAF = '#9fcf8c';
const STONE = '#d8d2c4';
const ROOF = '#e07a6a';
const BRASS = '#ffd84d';
const BALLOONS = { red: '#f08a7a', blue: '#8fbfe6', green: '#9fd88c', yellow: '#ffd84d' } as const;

type Curve = [P, P, P, P];
const cubic = ([a, b, c, d]: Curve, t: number): P => {
	const u = 1 - t;
	return [
		u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
		u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
	];
};
const sample = (curves: Curve[], per = 24): P[] => {
	const out: P[] = [];
	curves.forEach((curve, k) => {
		for (let i = k === 0 ? 0 : 1; i <= per; i++) out.push(cubic(curve, i / per));
	});
	return out;
};
const straight = (a: P, b: P): Curve => [a, [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3], [a[0] + ((b[0] - a[0]) * 2) / 3, a[1] + ((b[1] - a[1]) * 2) / 3], b];

// The road forks round the pond: balloons take the upper and lower roads in turn, and both roads are the same length.
const upper = (sign: 1 | -1): P[] => {
	const y = (v: number) => 125 + sign * (v - 125);
	return sample([
		straight([-24, 125], [78, 125]),
		[[78, 125], [112, y(125)], [112, y(64)], [150, y(64)]],
		straight([150, y(64)], [250, y(64)]),
		[[250, y(64)], [288, y(64)], [288, y(125)], [322, 125]],
		straight([322, 125], [424, 125]),
	]);
};
const UP = upper(1);
const DOWN = upper(-1);
const lengths = (road: P[]) => road.map((_, i) => road.slice(1, i + 1).reduce((sum, p, j) => sum + Math.hypot(p[0] - road[j]![0], p[1] - road[j]![1]), 0));
const ROAD_W = 11;

/** Points `w` to the side of a road line, for its edges. */
const side = (road: P[], w: number): P[] =>
	road.map((p, i) => {
		const a = road[Math.max(0, i - 1)]!;
		const b = road[Math.min(road.length - 1, i + 1)]!;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [p[0] - ((b[1] - a[1]) / len) * w, p[1] + ((b[0] - a[0]) / len) * w];
	});
const near = (road: P[], p: P, w: number) => road.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < w - 0.4);

// The three places a tower can stand: two by the upper road, one by the lower.
const PADS = { brook: [146, 28], mill: [262, 28], oak: [146, 222] } as const;

// For the CSS: each road as a path, and for each pad how far along its road (0 to 1) its shots land, and where.
const round = (n: number) => Math.round(n * 10) / 10;
for (const [name, y] of [['up', 64], ['down', 186]] as const)
	console.log(name, `M-24 125 L78 125 C112 125 112 ${y} 150 ${y} L250 ${y} C288 ${y} 288 125 322 125 L384 125`);
for (const [name, [x, y]] of Object.entries(PADS)) {
	const road = [...(y < 125 ? UP : DOWN).filter(([rx]) => rx < 384), [384, 125] as P];
	const along = lengths(road);
	let best = 0;
	road.forEach(([rx, ry], i) => {
		if (Math.hypot(rx - x, ry - y) < Math.hypot(road[best]![0] - x, road[best]![1] - y)) best = i;
	});
	console.log(name, 'end', (along[best]! / along.at(-1)!).toFixed(3), 'aim', round(road[best]![0] - x), round(road[best]![1] - y));
}

const s = sheet(120601);
const washed = part(s, () => {
	// The stream runs from the top edge into the pond, under the bridge.
	const stream: P[] = [];
	for (let t = 0; t <= 20; t++) stream.push([192 + Math.sin(t / 3) * 6 - t * 0.4, -4 + t * 5.4]);
	const banks = [...side(stream, 6), ...side(stream, -6).reverse()];
	fill(s, banks, WATER);
	const pond = ellipse(200, 125, 54, 27, 48);
	fill(s, pond, WATER);
	// Both roads, then their edges where no other road covers them.
	for (const road of [UP, DOWN]) fill(s, [...side(road, ROAD_W), ...side(road, -ROAD_W).reverse()], SAND);
	for (const road of [UP, DOWN]) {
		const other = road === UP ? DOWN : UP;
		for (const w of [ROAD_W, -ROAD_W]) {
			let run: P[] = [];
			for (const p of side(road, w)) {
				if (near(other, p, ROAD_W) || near(road, p, ROAD_W)) {
					if (run.length > 1) draw(s, run, 1.3);
					run = [];
				} else run.push(p);
			}
			if (run.length > 1) draw(s, run, 1.3);
		}
		for (let k = 0; k < road.length; k += 9) dot(s, road[k]![0] + ((k * 7) % 9) - 4, road[k]![1] + ((k * 5) % 7) - 3, 0.7);
	}
	// The stream's banks, broken where the bridge crosses.
	for (const w of [6, -6]) {
		const bank = side(stream, w);
		draw(s, bank.filter(([, y]) => y < 48), 1);
		draw(s, bank.filter(([, y]) => y > 80 && y < 101), 1);
	}
	loop(s, pond, 1.4);
	draw(s, arc(200, 125, 40, 16, 200, 250, 8), 0.7);
	draw(s, arc(208, 130, 30, 10, 20, 70, 8), 0.7);
	// The bridge: planks across the upper road where the stream passes.
	const deck = box(178, 50, 204, 78);
	fill(s, deck, BARK);
	loop(s, deck, 1.3);
	for (let y = 55; y < 78; y += 5) draw(s, [[179, y], [203, y]], 0.6);
	draw(s, [[176, 48], [176, 80]], 1.6);
	draw(s, [[206, 48], [206, 80]], 1.6);
	// Four stone pads, empty until a tower stands on one.
	for (const [x, y] of Object.values(PADS)) {
		const pad = ellipse(x, y + 8, 19, 8, 30);
		fill(s, pad, STONE);
		loop(s, pad, 1.2);
		draw(s, arc(x, y + 8, 13, 4.5, 20, 160, 10), 0.6);
		for (const a of [30, 110, 200, 290]) {
			const r = (a * Math.PI) / 180;
			draw(s, [[x + Math.cos(r) * 13, y + 8 + Math.sin(r) * 4.5], [x + Math.cos(r) * 19, y + 8 + Math.sin(r) * 8]], 0.6);
		}
	}
	// The windmill by the mill pad, top right.
	const tower: P[] = [[322, 70], [330, 24], [350, 24], [358, 70]];
	fill(s, tower, GHOST);
	loop(s, tower, 1.3);
	const cap: P[] = [[326, 26], [340, 12], [354, 26]];
	fill(s, cap, ROOF);
	loop(s, cap, 1.2);
	const door = roundRect(335, 54, 345, 70, 4);
	fill(s, door, BARK);
	loop(s, door, 1);
	for (const a of [20, 110, 200, 290]) {
		const r = (a * Math.PI) / 180;
		const tip: P = [340 + Math.cos(r) * 26, 26 + Math.sin(r) * 26];
		const n: P = [Math.cos(r + Math.PI / 2) * 5, Math.sin(r + Math.PI / 2) * 5];
		const sail: P[] = [[340 + Math.cos(r) * 6, 26 + Math.sin(r) * 6], tip, [tip[0] + n[0], tip[1] + n[1]], [340 + Math.cos(r) * 8 + n[0], 26 + Math.sin(r) * 8 + n[1]]];
		fill(s, sail, GHOST);
		loop(s, sail, 0.9);
		shade(s, sail, r, 1.8);
	}
	dot(s, 340, 26, 2);
	// The well by the well pad, bottom right.
	const wall = roundRect(326, 214, 354, 236, 3);
	fill(s, wall, STONE);
	loop(s, wall, 1.3);
	for (const y of [221, 228]) draw(s, [[327, y], [353, y]], 0.6);
	for (const [x0, y0] of [[334, 214], [344, 221], [332, 228]] as const) draw(s, [[x0, y0], [x0, y0 + 7]], 0.6);
	draw(s, [[328, 214], [328, 192]], 1.4);
	draw(s, [[352, 214], [352, 192]], 1.4);
	const roof: P[] = [[322, 194], [340, 182], [358, 194]];
	fill(s, roof, ROOF);
	loop(s, roof, 1.2);
	draw(s, [[340, 196], [340, 206]], 0.8);
	const bucket = roundRect(336, 205, 344, 212, 1.5);
	fill(s, bucket, BARK);
	loop(s, bucket, 0.9);
	// The woods by the woods pad, bottom left, and two trees top left.
	for (const [x, y, r] of [[30, 212, 16], [68, 226, 14], [100, 204, 12], [16, 236, 10], [40, 22, 16], [82, 34, 12], [16, 52, 11]] as const) {
		const trunk = box(x - 2.5, y + r * 0.6, x + 2.5, y + r + 6);
		fill(s, trunk, NUT);
		loop(s, trunk, 0.9);
		const crown: P[] = [];
		for (let k = 0; k < 28; k++) {
			const a = (k / 28) * Math.PI * 2;
			const bump = 1 + 0.12 * Math.sin(a * 6 + x);
			crown.push([x + Math.cos(a) * r * bump, y + Math.sin(a) * r * 0.9 * bump]);
		}
		fill(s, crown, LEAF);
		loop(s, crown, 1.2);
		shade(s, arc(x, y, r * 0.85, r * 0.75, 20, 150, 12), -0.8, 2.2);
	}
	// Reeds at the pond's edge.
	for (const [x, y] of [[156, 132], [161, 136], [244, 112], [249, 116]] as const) {
		draw(s, [[x, y], [x + 1, y - 12]], 0.9);
		const head = ellipse(x + 1, y - 14, 1.6, 3.6, 10);
		fill(s, head, NUT);
		loop(s, head, 0.7);
	}
});
// On the bare page: grass tufts, a hedge gap where the balloons come in, and a fence gap where they get out.
for (let k = 0; k < 110; k++) {
	const x = (k * 97) % 400;
	const y = (k * 61) % 488;
	const p: P = [x, y];
	if (near(UP, p, ROAD_W + 6) || near(DOWN, p, ROAD_W + 6)) continue;
	if (Math.hypot(x - 200, (y - 125) * 2) < 62 || (x > 160 && x < 215 && y < 110)) continue;
	if (Object.values(PADS).some(([px, py]) => Math.hypot(px - x, py + 8 - y) < 24)) continue;
	if ((x > 315 && y < 66) || (x > 318 && y > 180) || (x < 112 && (y > 192 || y < 64))) continue;
	if (y > 250 && (x < 196 || y > 352) && !(y > 456 && (x < 60 || x > 340))) continue;
	draw(s, [[x - 3, y], [x - 1, y - 4]], 0.7);
	draw(s, [[x, y], [x + 1, y - 5]], 0.7);
	draw(s, [[x + 3, y], [x + 4, y - 3]], 0.7);
}
const bushes = part(s, () => {
	// The signpost whose plank sends a wave, bottom left.
	for (const x of [40, 150]) {
		const post = box(x - 4, 326, x + 4, 352);
		fill(s, post, NUT);
		loop(s, post, 1.2);
	}
	const plank: P[] = [[14, 280], [176, 280], [186, 303], [176, 326], [14, 326]];
	fill(s, plank, BARK);
	loop(s, plank, 1.6);
	for (const y of [292, 314]) draw(s, [[18, y + ((y * 7) % 3)], [170, y]], 0.5);
	dot(s, 22, 288, 1.4);
	dot(s, 22, 318, 1.4);
	// The scoreboard, bottom right: a white board in a wooden frame on two legs.
	for (const x of [70, 330]) {
		const leg = box(x - 4, 448, x + 4, 482);
		fill(s, leg, NUT);
		loop(s, leg, 1.2);
	}
	const frame = roundRect(30, 372, 370, 450, 6);
	fill(s, frame, BARK);
	loop(s, frame, 1.6);
	const board = roundRect(40, 382, 360, 440, 3);
	fill(s, board, GHOST);
	loop(s, board, 1.2);
	draw(s, [[200, 386], [200, 436]], 0.7);
	for (const [x, y, r] of [[6, 92, 12], [14, 78, 9], [6, 158, 12], [15, 172, 9]] as const) {
		const bush: P[] = [];
		for (let k = 0; k < 24; k++) {
			const a = (k / 24) * Math.PI * 2;
			const bump = 1 + 0.14 * Math.sin(a * 5 + y);
			bush.push([x + Math.cos(a) * r * bump, y + Math.sin(a) * r * 0.85 * bump]);
		}
		fill(s, bush, LEAF);
		loop(s, bush, 1.2);
		shade(s, arc(x, y, r * 0.8, r * 0.7, 20, 150, 10), -0.8, 2.2);
	}
});
for (const [y0, y1] of [[70, 108], [142, 184]] as const) {
	for (let y = y0; y <= y1; y += 9) draw(s, [[388, y - 4], [388, y + 4]], 1.3);
	draw(s, [[384, y0], [384, y1]], 0.9);
	draw(s, [[392, y0 + 2], [392, y1 - 2]], 0.9);
}
write('editor-setup-pane-meadow', finish(s, '0 -12 400 500', [], washed + bushes));

/** One drawing on its own sheet, all pastel with dark ink. */
function thing(name: string, seed: number, view: string, marks: (s: Sheet) => void, bare?: (s: Sheet) => void) {
	const sh = sheet(seed);
	const drawn = part(sh, () => marks(sh));
	bare?.(sh);
	write(`editor-setup-pane-${name}`, finish(sh, view, [], drawn));
}

// The cannon, front-on on its pad: a fat barrel tipped up toward the road, wooden wheels either side.
thing('cannon', 120602, '0 0 60 60', (sh) => {
	const carriage = roundRect(16, 34, 44, 50, 3);
	fill(sh, carriage, BARK);
	loop(sh, carriage, 1.3);
	for (const x of [12, 48]) {
		const wheel = ellipse(x, 44, 7, 11, 20);
		fill(sh, wheel, BARK);
		loop(sh, wheel, 1.3);
		for (let a = 0; a < 180; a += 45) {
			const r = (a * Math.PI) / 180;
			draw(sh, [[x - Math.cos(r) * 6, 44 - Math.sin(r) * 10], [x + Math.cos(r) * 6, 44 + Math.sin(r) * 10]], 0.6);
		}
		dot(sh, x, 44, 1.6);
	}
	const barrel = ellipse(30, 30, 13, 13, 30);
	fill(sh, barrel, '#8c8a86');
	loop(sh, barrel, 1.5);
	const mouth = ellipse(30, 26, 8, 8, 24);
	fill(sh, mouth, '#2d2a24');
	loop(sh, mouth, 1.2);
	draw(sh, arc(30, 30, 11, 11, 40, 140, 10), 0.9);
	shade(sh, arc(30, 30, 12, 12, 20, 160, 12), -0.6, 2);
	const band = arc(30, 30, 13.5, 13.5, 200, 340, 12);
	draw(sh, band, 1.1);
});

// The darts: a crossbow on a crate, loaded with a big feathered dart, front-on.
thing('darts', 120603, '0 0 60 60', (sh) => {
	const crate = box(17, 38, 43, 56);
	fill(sh, crate, BARK);
	loop(sh, crate, 1.3);
	for (const y of [44, 50]) draw(sh, [[18, y], [42, y]], 0.6);
	draw(sh, [[17, 38], [43, 56]], 0.7);
	const stock = roundRect(25, 14, 35, 40, 3);
	fill(sh, stock, NUT);
	loop(sh, stock, 1.3);
	const limbs: P[] = [...arc(30, 40, 27, 20, 196, 344, 18), ...arc(30, 40, 23, 15, 344, 196, 18)];
	fill(sh, limbs, NUT);
	loop(sh, limbs, 1.3);
	// The dart: brass tip up, red flights down.
	draw(sh, [[30, 7], [30, 32]], 1.8);
	const tip: P[] = [[26.5, 10], [30, 1], [33.5, 10]];
	fill(sh, tip, BRASS);
	loop(sh, tip, 1.1);
	const flights: P[] = [[30, 27], [23, 36], [30, 32], [37, 36]];
	fill(sh, flights, ROOF);
	loop(sh, flights, 1.1);
}, (sh) => {
	draw(sh, [[4.5, 33], [30, 31], [55.5, 33]], 0.8);
});

// What each tower fires: a cannonball, and a dart pointing the way it flies (up the sheet).
thing('ball', 120604, '0 0 20 20', (sh) => {
	const ball = ellipse(10, 10, 6, 6, 20);
	fill(sh, ball, '#55524c');
	loop(sh, ball, 1.2);
	draw(sh, arc(10, 10, 3.5, 3.5, 200, 260, 6), 0.8);
});
thing('dart', 120605, '0 0 20 20', (sh) => {
	const tip: P[] = [[8.4, 5], [10, 0.5], [11.6, 5]];
	fill(sh, tip, BRASS);
	loop(sh, tip, 0.8);
	const flights: P[] = [[10, 14], [6.5, 19], [10, 17], [13.5, 19]];
	fill(sh, flights, ROOF);
	loop(sh, flights, 0.8);
}, (sh) => draw(sh, [[10, 4], [10, 15]], 1.2));

// A cannon's puff of smoke at the muzzle.
thing('smoke', 120606, '0 0 40 40', (sh) => {
	for (const [x, y, r] of [[20, 24, 9], [12, 18, 7], [28, 16, 7], [20, 10, 6]] as const) {
		const cloud = ellipse(x, y, r, r * 0.9, 20);
		fill(sh, cloud, GHOST);
		loop(sh, cloud, 1);
	}
});

// The balloons, one sheet per colour: a round body, a knot and a curly string.
for (const [name, colour] of Object.entries(BALLOONS)) {
	thing(`balloon-${name}`, 120610 + name.length, '0 0 40 56', (sh) => {
		const body: P[] = [];
		for (let k = 0; k < 40; k++) {
			const a = (k / 40) * Math.PI * 2;
			const r = 1 + 0.1 * Math.max(0, Math.sin(a));
			body.push([20 + Math.cos(a) * 14, 18 + Math.sin(a) * 15 * r]);
		}
		fill(sh, body, colour);
		loop(sh, body, 1.4);
		const knot: P[] = [[17.5, 36.5], [20, 33], [22.5, 36.5]];
		fill(sh, knot, colour);
		loop(sh, knot, 1);
		draw(sh, arc(20, 18, 9, 10, 200, 250, 6), 1.6);
		shade(sh, arc(20, 30, 8, 3, 20, 160, 6), -0.6, 2.2);
		// A cheeky face: two eyes and a grin.
		dot(sh, 15.5, 16, 1.7);
		dot(sh, 24.5, 16, 1.7);
		draw(sh, arc(20, 20, 5.5, 4, 25, 155, 10), 1.1);
	}, (sh) => {
		const string: P[] = [];
		for (let t = 0; t <= 14; t++) string.push([20 + Math.sin(t / 1.6) * 2.2, 37 + t * 1.3]);
		draw(sh, string, 0.9);
	});
}

// A balloon going pop: a star of torn rubber scraps.
thing('burst', 120620, '0 0 56 56', (sh) => {
	const star: P[] = [];
	for (let k = 0; k < 16; k++) {
		const a = (k / 16) * Math.PI * 2;
		const r = k % 2 ? 9 : 20 + (k % 4) * 2;
		star.push([28 + Math.cos(a) * r, 28 + Math.sin(a) * r]);
	}
	fill(sh, star, BRASS);
	loop(sh, star, 1.2);
}, (sh) => {
	for (const a of [15, 95, 170, 250, 320]) {
		const r = (a * Math.PI) / 180;
		const x = 28 + Math.cos(r) * 25;
		const y = 28 + Math.sin(r) * 25;
		const scrap: P[] = [[x - 2.5, y - 1], [x + 1, y - 3], [x + 3, y + 1.5], [x - 1, y + 2.5]];
		loop(sh, scrap, 0.9);
	}
});

// The look a balloon gives the tower about to hit it: wide eyes and an O, drawn to sit on any balloon.
thing('eek', 120630, '0 0 40 56', (sh) => {
	for (const x of [15, 25]) {
		const eye = ellipse(x, 15, 3.4, 3.8, 14);
		fill(sh, eye, '#fff7ea');
		loop(sh, eye, 1);
		dot(sh, x, 14, 1.3);
	}
	const mouth = ellipse(20, 23, 2.6, 3.2, 12);
	fill(sh, mouth, '#2d2a24');
	loop(sh, mouth, 0.9);
	draw(sh, [[11, 9], [17, 11]], 1);
	draw(sh, [[29, 9], [23, 11]], 1);
});

// The bow tower, two frames side by side: a kid on a crate aiming the crossbow, then the dart gone and an arm up.
thing('bow', 120640, '0 0 140 60', (sh) => {
	for (const [dx, loosed] of [[0, false], [70, true]] as const) {
		const crate = box(dx + 8, 40, dx + 40, 58);
		fill(sh, crate, BARK);
		loop(sh, crate, 1.3);
		for (const y of [46, 52]) draw(sh, [[dx + 9, y], [dx + 39, y]], 0.6);
		draw(sh, [[dx + 8, 40], [dx + 40, 58]], 0.7);
		const stock = roundRect(dx + 19, 16, dx + 29, 40, 3);
		fill(sh, stock, NUT);
		loop(sh, stock, 1.3);
		const limbs: P[] = [...arc(dx + 24, 36, 21, 16, 196, 344, 16), ...arc(dx + 24, 36, 18, 12, 344, 196, 16)];
		fill(sh, limbs, NUT);
		loop(sh, limbs, 1.3);
		if (!loosed) {
			draw(sh, [[dx + 24, 8], [dx + 24, 30]], 1.6);
			const tip: P[] = [[dx + 21, 10], [dx + 24, 2], [dx + 27, 10]];
			fill(sh, tip, BRASS);
			loop(sh, tip, 1);
			const flights: P[] = [[dx + 24, 26], [dx + 18, 33], [dx + 24, 30], [dx + 30, 33]];
			fill(sh, flights, ROOF);
			loop(sh, flights, 1);
		}
		// The kid beside the crate: body, head, a cap, one hand on the bow and the other on the crate or thrown up.
		const body = roundRect(dx + 46, 34, dx + 62, 58, 5);
		fill(sh, body, '#7fb0d8');
		loop(sh, body, 1.2);
		const head = ellipse(dx + 54, 26, 8, 8, 24);
		fill(sh, head, '#e9b98a');
		loop(sh, head, 1.2);
		const cap: P[] = [...arc(dx + 54, 26, 8.5, 8, 180, 360, 12), [dx + 45, 24]];
		fill(sh, cap, ROOF);
		loop(sh, cap, 1);
		dot(sh, dx + 51, 27, 1.1);
		dot(sh, dx + 57, 27, 1.1);
		if (loosed) {
			draw(sh, arc(dx + 54, 29, 3, 2.5, 20, 160, 8), 0.9);
			draw(sh, [[dx + 61, 38], [dx + 66, 22]], 2.2);
			dot(sh, dx + 66, 20, 2);
		} else {
			draw(sh, [[dx + 51, 31], [dx + 57, 31]], 0.9);
			draw(sh, [[dx + 47, 40], [dx + 34, 34]], 2.2);
		}
		draw(sh, [[dx + 47, 44], [dx + 40, 46]], 2.2);
	}
}, (sh) => {
	draw(sh, [[5, 34], [24, 30], [43, 34]], 0.8);
	draw(sh, [[75, 36], [94, 36], [113, 36]], 0.8);
});

// The duck on the pond, three frames side by side: watching, cross that balloons got away, glad when all six popped.
thing('duck', 120650, '0 0 180 56', (sh) => {
	for (const [dx, mood] of [[0, 'calm'], [60, 'cross'], [120, 'glad']] as const) {
		const body: P[] = [...arc(dx + 30, 38, 20, 11, 0, 180, 18), [dx + 8, 36], [dx + 12, 30], [dx + 44, 30], [dx + 52, 26], [dx + 50, 36]];
		fill(sh, body, '#fbfaf5');
		loop(sh, body, 1.4);
		if (mood === 'glad') {
			const wing: P[] = [[dx + 22, 32], [dx + 30, 8], [dx + 40, 30]];
			fill(sh, wing, '#fbfaf5');
			loop(sh, wing, 1.2);
			draw(sh, [[dx + 28, 16], [dx + 32, 26]], 0.6);
		} else draw(sh, arc(dx + 32, 36, 9, 5, 200, 340, 10), 0.9);
		const headY = mood === 'glad' ? 16 : 20;
		const head = ellipse(dx + 16, headY, 8, 8, 24);
		fill(sh, head, '#fbfaf5');
		loop(sh, head, 1.3);
		draw(sh, [[dx + 13, headY + 7], [dx + 14, 30]], 1.2);
		const open = mood !== 'calm';
		const beak: P[] = open
			? [[dx + 9, headY + 1], [dx + 1, headY - 2], [dx + 6, headY + 2], [dx + 1, headY + 6], [dx + 9, headY + 4]]
			: [[dx + 9, headY + 1], [dx + 1, headY + 3], [dx + 9, headY + 5]];
		fill(sh, beak, '#ffb347');
		loop(sh, beak, 1);
		dot(sh, dx + 14, headY - 1, 1.5);
		if (mood === 'cross') {
			draw(sh, [[dx + 10, headY - 6], [dx + 17, headY - 3]], 1.3);
			draw(sh, [[dx + 22, headY - 10], [dx + 24, headY - 5]], 0.9);
			draw(sh, [[dx + 26, headY - 9], [dx + 25, headY - 4]], 0.9);
		}
	}
}, (sh) => {
	for (const dx of [0, 60, 120]) {
		draw(sh, arc(dx + 30, 47, 24, 4, 10, 170, 14), 0.8);
		draw(sh, [[dx + 2, 50], [dx + 10, 50]], 0.6);
	}
});
