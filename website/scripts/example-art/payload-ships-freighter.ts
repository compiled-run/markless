// The freighter for The payload "the values travel with the page": a cargo ship with a glass hold, three crates of goods, and the stops on its route.
// Run from website/: node --experimental-strip-types scripts/example-art/payload-ships-freighter.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const SAND = '#f2b36b';
const SEA = '#9cc8e8';
const MOON = '#c9a6e0';
const HULL = '#c8d3dc';
const WOOD = '#c9a27a';
const ICE = '#dff1fb';
const DOUGH = '#e9b27a';
const STEEL = '#b9b4c4';
const NIGHT = '#2c3a63';
const STARLIGHT = '#f6ecc4';

const star = (s: Sheet, x: number, y: number, r: number) => {
	draw(s, [[x - r, y], [x + r, y]], 0.8);
	draw(s, [[x, y - r], [x, y + r]], 0.8);
};

// The sky, 240 x 260 inside a 282-tall frame that matches the scene, painted night blue edge to edge in both themes, drawn to tile sideways so it can slide past as the ship flies.
function sky(): string {
	const s = sheet(7101);
	s.wash += `<path fill="${NIGHT}" d="M0 -11H240V271H0Z"/>`;
	const far = ellipse(58, 150, 11, 11, 20);
	s.wash += `<path fill="${MOON}" d="${pathOf(far, true)}"/>`;
	const marks = onAccent(s, () => {
		loop(s, far, 1);
		shade(s, ellipse(61, 153, 7, 7, 12), -0.9, 1.6);
	});
	const [ink, hatch] = [s.ink.length, s.hatch.length];
	const stars: [number, number, number][] = [];
	let k = 7;
	for (let i = 0; i < 46; i++) {
		k = (k * 73 + 19) % 997;
		stars.push([6 + (k % 228), 4 + ((k * 7) % 250), i % 5 === 0 ? 3 : 0]);
	}
	for (const [x, y, r] of stars) {
		if (Math.hypot(x - 58, y - 150) < 24) continue;
		if (r > 0) star(s, x, y, r);
		else dot(s, x, y, 0.8);
	}
	draw(s, arc(58, 151, 20, 5, 200, 340, 12), 1);
	draw(s, arc(58, 149, 20, 5, -20, 20, 4), 1);
	draw(s, arc(58, 149, 20, 5, 160, 200, 4), 1);
	loop(s, ellipse(140, 36, 4, 4, 10), 0.9);
	const light = `<path fill="${STARLIGHT}" d="${s.ink.slice(ink)}"/>`;
	s.ink = s.ink.slice(0, ink);
	s.hatch = s.hatch.slice(0, hatch);
	return finish(s, '0 -11 240 282', [], marks + light);
}

// One ice cube, a rubber duck and a ring doughnut, drawn at (x, y) in size `k`.
function cube(s: Sheet, x: number, y: number, k: number) {
	const body = roundRect(x - 4 * k, y - 4 * k, x + 4 * k, y + 4 * k, 1.6 * k);
	dab(s, body, ICE);
	loop(s, body, 0.9);
	draw(s, [[x - 2 * k, y - 2.4 * k], [x + 1 * k, y - 2.4 * k]], 0.6);
}

function duck(s: Sheet, x: number, y: number, k: number) {
	const body: P[] = [[x - 6 * k, y - 1 * k], [x - 4 * k, y + 3.5 * k], [x + 4 * k, y + 3.5 * k], [x + 6 * k, y], [x + 3 * k, y - 1.5 * k], [x - 1 * k, y - 1 * k], [x - 5 * k, y - 3 * k]];
	const head = ellipse(x + 2.4 * k, y - 4 * k, 2.6 * k, 2.4 * k, 12);
	const beak: P[] = [[x + 4.6 * k, y - 4.4 * k], [x + 7.6 * k, y - 3.6 * k], [x + 4.6 * k, y - 2.8 * k]];
	dab(s, body, YELLOW);
	dab(s, head, YELLOW);
	dab(s, beak, RED);
	loop(s, body, 0.9);
	loop(s, head, 0.9);
	loop(s, beak, 0.7);
	dot(s, x + 2.8 * k, y - 4.6 * k, 0.5 * k);
	draw(s, arc(x - 0.5 * k, y + 0.4 * k, 2.4 * k, 1.4 * k, 20, 160, 6), 0.6);
}

function doughnut(s: Sheet, x: number, y: number, k: number) {
	const ring = ellipse(x, y, 5.4 * k, 3.6 * k, 16);
	const icing: P[] = [...arc(x, y, 5 * k, 3.2 * k, 190, 350, 10), [x + 4 * k, y + 0.6 * k], [x + 2 * k, y - 0.2 * k], [x, y + 0.8 * k], [x - 2.4 * k, y - 0.2 * k], [x - 4.4 * k, y + 0.8 * k]];
	dab(s, ring, DOUGH);
	dab(s, icing, PINK);
	loop(s, ring, 0.9);
	loop(s, ellipse(x, y - 0.6 * k, 1.6 * k, 0.9 * k, 10), 0.7);
	for (const [dx, dy] of [[-3, -1.6], [2.6, -1.8], [0.4, -2.6]]) draw(s, [[x + dx * k, y + dy * k], [x + (dx + 0.8) * k, y + (dy + 0.3) * k]], 0.6);
}

type Good = 'ice' | 'ducks' | 'doughnuts';
const drawGood = { ice: cube, ducks: duck, doughnuts: doughnut };

// Where each of six goods sits in a 40 x 44 crate: bottom row of three, then two, then one on top.
const STACK: P[] = [[11, 34], [20, 34], [29, 34], [15.5, 25.5], [24.5, 25.5], [20, 17]];

// A crate with glass sides: six frames side by side, holding one to six of a good, 240 x 44.
function crate(good: Good): string {
	const s = sheet(7201 + good.length * 13);
	const paper: P[][] = [];
	const marks = onAccent(s, () => {
		for (let n = 1; n <= 6; n++) {
			const x0 = (n - 1) * 40;
			const glass = box(x0 + 4, 8, x0 + 36, 40);
			dab(s, glass, '#eef5f7');
			for (const [x, y] of STACK.slice(0, n)) drawGood[good](s, x0 + x!, y!, good === 'ice' ? 1.05 : 0.8);
			for (const plank of [box(x0 + 2, 0, x0 + 38, 10), box(x0 + 2, 39, x0 + 38, 43)]) {
				dab(s, plank, WOOD);
				loop(s, plank, 1.2);
			}
			for (const post of [box(x0 + 2, 9, x0 + 6, 40), box(x0 + 34, 9, x0 + 38, 40)]) {
				dab(s, post, WOOD);
				loop(s, post, 1.1);
			}
						draw(s, [[x0 + 30, 36], [x0 + 32, 34]], 0.6);
		}
	});
	return finish(s, '0 0 240 44', paper, marks);
}

// The ship, 208 x 118, nose to the right. Drawn in two layers: the hold behind the crates, and the hull in front with the window cut out.
const HOLD = { x0: 30, y0: 40, x1: 158, y1: 96 };
const HULL_SHAPE: P[] = [[22, 30], [150, 26], [176, 30], [198, 46], [206, 64], [200, 86], [180, 102], [150, 106], [22, 104], [16, 90], [16, 44]];

function holdBack(): string {
	const s = sheet(7301);
	const { x0, y0, x1, y1 } = HOLD;
	const room = box(x0, y0, x1, y1);
	dab(s, room, '#a9b6c2');
	const marks = onAccent(s, () => {
		for (const x of [x0 + 43, x0 + 86]) draw(s, [[x, y0 + 2], [x, y1 - 2]], 0.7);
		draw(s, [[x0 + 2, y1 - 3], [x1 - 2, y1 - 3]], 1);
		shade(s, box(x0 + 2, y0 + 2, x1 - 2, y0 + 10), 0.6, 2.2);
		for (const x of [x0 + 20, x0 + 63, x0 + 106]) loop(s, ellipse(x, y0 + 6, 3, 2, 8), 0.6);
	});
	return finish(s, '0 0 208 118', [], marks);
}

function hullFront(): string {
	const s = sheet(7401);
	const { x0, y0, x1, y1 } = HOLD;
	const window = box(x0, y0, x1, y1);
	const finTop: P[] = [[24, 31], [30, 8], [44, 6], [58, 29]];
	const finLow: P[] = [[24, 103], [30, 118], [46, 118], [60, 105]];
	const nozzle: P[] = [[16, 50], [2, 44], [2, 92], [16, 86]];
	const cockpit: P[] = [[168, 34], [190, 46], [196, 62], [172, 62]];
	const stripe: P[] = [[16, 98], [166, 100], [160, 105], [22, 104]];
	const sign = box(40, 14, 150, 27);
	const marks = onAccent(s, () => {
		for (const fin of [finTop, finLow]) {
			dab(s, fin, RED);
			loop(s, fin, 1.4);
		}
		dab(s, nozzle, STEEL);
		loop(s, nozzle, 1.4);
		for (const x of [7, 12]) draw(s, [[x, 47], [x, 89]], 0.7);
		dab(s, HULL_SHAPE, HULL);
		dab(s, stripe, YELLOW);
		dab(s, cockpit, BLUE);
		dab(s, sign, '#3a3f45');
		loop(s, HULL_SHAPE, 1.8);
		loop(s, cockpit, 1.3);
		draw(s, [[176, 40], [182, 52]], 0.7);
		loop(s, sign, 1.2);
		draw(s, [[60, 27], [60, 30]], 1);
		draw(s, [[130, 27], [130, 30]], 1);
		draw(s, [[16, 98], [166, 100]], 1);
		// The window's frame and its bolts.
		loop(s, window, 1.6);
		loop(s, box(x0 - 4, y0 - 4, x1 + 4, y1 + 4), 1.1);
		for (const [x, y] of [[x0 - 1.5, y0 - 1.5], [x1 + 1.5, y0 - 1.5], [x0 - 1.5, y1 + 1.5], [x1 + 1.5, y1 + 1.5], [94, y0 - 1.5], [94, y1 + 1.5]] as P[]) dot(s, x, y, 0.9);
		shade(s, [[170, 86], [196, 72], [190, 90], [176, 100]], -0.9, 1.8);
		for (const [x, y] of [[166, 74], [172, 82], [180, 70]] as P[]) dot(s, x, y, 0.8);
		// A little pilot in the cockpit: a round head, a visor of glass and a wave.
		loop(s, ellipse(180, 54, 5, 5, 12), 1);
		dot(s, 182, 53, 0.7);
		draw(s, arc(181, 56, 2, 1.2, 10, 170, 5), 0.6);
	});
	// The window lets the hold show through: paper fills only the hull outside it.
	const hole = `<path class="cut" fill-rule="evenodd" d="M0 0H208V118H0Z M${x0} ${y0}H${x1}V${y1}H${x0}Z"/>`;
	const drawing = finish(s, '0 0 208 118', [], marks);
	// Clip everything to the hull minus the window, so a crate falling behind it is hidden.
	return drawing
		.replace('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 208 118">', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 208 118"><defs><clipPath id="w">${hole.replace('class="cut" fill-rule', 'clip-rule')}</clipPath></defs><g clip-path="url(#w)">`)
		.replace('</svg>', '</g></svg>');
}

// The engine's flame, 34 x 24, pointing left.
function flame(): string {
	const s = sheet(7501);
	const outer: P[] = [[34, 2], [16, 4], [8, 9], [0, 12], [8, 15], [16, 20], [34, 22]];
	const inner: P[] = [[34, 7], [22, 8], [14, 12], [22, 16], [34, 17]];
	dab(s, outer, RED);
	dab(s, inner, YELLOW);
	const marks = onAccent(s, () => {
		draw(s, outer, 1.2);
		draw(s, inner, 0.9);
	});
	return finish(s, '0 0 34 24', [], marks);
}

// A thought bubble from the next planet, 40 x 34: three frames for ice, ducks and doughnuts.
function wants(): string {
	const s = sheet(7601);
	let icons = '';
	for (const [i, good] of (['ice', 'ducks', 'doughnuts'] as Good[]).entries()) {
		const x0 = i * 40;
		const cloud = arc(x0 + 20, 14, 17, 11, 0, 360, 24);
		const puff = ellipse(x0 + 31, 30, 2.6, 2.2, 10);
		s.wash += `<path fill="${STARLIGHT}" d="${pathOf(cloud, true)}${pathOf(puff, true)}"/>`;
		icons += onAccent(s, () => {
			loop(s, cloud, 1.2);
			loop(s, puff, 0.9);
			drawGood[good](s, x0 + 20, 14, good === 'ice' ? 1.3 : 1.2);
		});
	}
	return finish(s, '0 0 120 34', [], icons);
}

// A planet, 220 x 220, two frames side by side: waiting for its order, and happy with it. Only its top shows when the ship is over it.
type Face = { waiting: (s: Sheet, x0: number) => void; fed: (s: Sheet, x0: number) => void };

const C = 110;
const R = 108;

function planet(seed: number, colour: string, surface: (s: Sheet, x0: number) => void, face: Face): string {
	const s = sheet(seed);
	const marks = onAccent(s, () => {
		for (const [i, mood] of (['waiting', 'fed'] as const).entries()) {
			const x0 = i * 220;
			const disc = ellipse(x0 + C, C, R, R, 64);
			dab(s, disc, colour);
			loop(s, disc, 1.8);
			shade(s, [...arc(x0 + C, C, R - 4, R - 4, 20, 160, 20)], -0.9, 2.8);
			surface(s, x0);
			face[mood](s, x0);
		}
	});
	return finish(s, '0 0 440 220', [], marks);
}

const eyes = (s: Sheet, x0: number, y: number, kind: 'round' | 'happy' | 'droop' | 'wide') => {
	for (const x of [x0 + 88, x0 + 132]) {
		if (kind === 'happy') draw(s, arc(x, y + 2, 7, 6, 200, 340, 8), 1.6);
		else if (kind === 'droop') {
			loop(s, ellipse(x, y, 6, 6.5, 14), 1.3);
			dot(s, x, y + 2.5, 2.2);
			draw(s, [[x - 8, y - 5], [x + 8, y - 2]], 1.2);
		} else {
			const r = kind === 'wide' ? 8 : 6;
			loop(s, ellipse(x, y, r, r * 1.1, 14), 1.3);
			dot(s, x + 1, y + 1, kind === 'wide' ? 3 : 2.4);
		}
	}
};

const dusty: Face = {
	waiting: (s, x0) => {
		eyes(s, x0, 32, 'droop');
		// Mouth open, tongue out, two drops of sweat.
		const mouth: P[] = [...arc(x0 + 110, 52, 14, 7, 0, 180, 10), [x0 + 96, 52]];
		loop(s, mouth, 1.4);
		const tongue: P[] = [...arc(x0 + 112, 60, 6, 7, 0, 180, 8)];
		dab(s, tongue, PINK);
		loop(s, tongue, 1);
		for (const [x, y] of [[x0 + 72, 24], [x0 + 150, 20]] as P[]) {
			const drop: P[] = [[x, y - 5], [x + 3, y + 1], [x, y + 4], [x - 3, y + 1]];
			dab(s, drop, SEA);
			loop(s, drop, 0.9);
		}
	},
	fed: (s, x0) => {
		eyes(s, x0, 32, 'happy');
		draw(s, arc(x0 + 110, 46, 16, 10, 20, 160, 12), 1.6);
		for (const [x, y] of [[x0 + 84, 6], [x0 + 95, 3], [x0 + 106, 2], [x0 + 117, 2], [x0 + 128, 3], [x0 + 100, -6], [x0 + 112, -6], [x0 + 124, -5], [x0 + 106, -14], [x0 + 118, -13]] as P[]) cube(s, x, y + 12, 1.3);
	},
};

const tub: Face = {
	waiting: (s, x0) => {
		eyes(s, x0, 34, 'round');
		draw(s, arc(x0 + 110, 62, 12, 7, 200, 340, 10), 1.5);
		const tear: P[] = [[x0 + 134, 44], [x0 + 137, 50], [x0 + 134, 53], [x0 + 131, 50]];
		dab(s, tear, BLUE);
		loop(s, tear, 0.9);
	},
	fed: (s, x0) => {
		eyes(s, x0, 34, 'happy');
		const grin: P[] = [...arc(x0 + 110, 50, 18, 12, 0, 180, 12), [x0 + 92, 50]];
		dab(s, grin, RED);
		loop(s, grin, 1.5);
		for (const [x, y] of [[x0 + 62, 16], [x0 + 86, 4], [x0 + 112, 0], [x0 + 138, 3], [x0 + 160, 14]] as P[]) duck(s, x, y + 9, 1.5);
	},
};

const gulp: Face = {
	waiting: (s, x0) => {
		eyes(s, x0, 26, 'wide');
		const mouth = ellipse(x0 + 110, 56, 20, 15, 20);
		dab(s, mouth, '#5a3d5c');
		loop(s, mouth, 1.6);
		const tongue: P[] = [...arc(x0 + 110, 66, 10, 5, 180, 360, 8)];
		dab(s, tongue, PINK);
		draw(s, tongue, 0.9);
	},
	fed: (s, x0) => {
		eyes(s, x0, 26, 'happy');
		// Cheeks full, mouth shut and chewing, crumbs and one doughnut still going in.
		for (const x of [x0 + 80, x0 + 140]) {
			const cheek = ellipse(x, 52, 12, 9, 14);
			dab(s, cheek, PINK);
			loop(s, cheek, 1.1);
		}
		draw(s, [[x0 + 96, 54], [x0 + 104, 57], [x0 + 112, 54], [x0 + 120, 57], [x0 + 126, 54]], 1.6);
		doughnut(s, x0 + 128, 60, 1.4);
		for (const [x, y] of [[x0 + 100, 66], [x0 + 112, 70], [x0 + 92, 72]] as P[]) dot(s, x, y, 1);
	},
};

const dunes = (s: Sheet, x0: number) => {
	for (const [y, from, to] of [[20, 50, 100], [16, 120, 170], [78, 30, 70], [92, 150, 196], [120, 20, 80], [130, 120, 190], [168, 50, 150]]) {
		draw(s, Array.from({ length: 9 }, (_, i): P => [x0 + from! + ((to! - from!) * i) / 8, y! + Math.sin(i * 0.9) * 2.4]), 0.8);
	}
	// A cactus on the skyline.
	const cactus: P[] = [[x0 + 40, 26], [x0 + 40, 12], [x0 + 43, 10], [x0 + 46, 12], [x0 + 46, 26]];
	dab(s, cactus, GREEN);
	loop(s, cactus, 1);
};

const water = (s: Sheet, x0: number) => {
	for (const [x, y, r] of [[x0 + 60, 80, 6], [x0 + 74, 92, 3.5], [x0 + 160, 76, 5], [x0 + 150, 96, 3], [x0 + 46, 130, 4], [x0 + 178, 124, 6], [x0 + 110, 150, 7], [x0 + 128, 172, 3.5]] as [number, number, number][]) {
		loop(s, ellipse(x, y, r, r, 12), 0.9);
		draw(s, arc(x - r * 0.3, y - r * 0.3, r * 0.45, r * 0.45, 200, 290, 4), 0.6);
	}
	for (const y of [104, 140, 186]) draw(s, Array.from({ length: 13 }, (_, i): P => [x0 + 30 + i * 13, y + Math.sin(i * 1.3) * 2]), 0.8);
};

const craters = (s: Sheet, x0: number) => {
	for (const [x, y, r] of [[x0 + 48, 40, 9], [x0 + 172, 44, 7], [x0 + 60, 120, 14], [x0 + 160, 140, 11], [x0 + 104, 182, 9]] as [number, number, number][]) {
		loop(s, ellipse(x, y, r, r * 0.7, 14), 1.1);
		shade(s, ellipse(x + 1.5, y + 1, r * 0.7, r * 0.45, 10), -0.9, 1.6);
	}
};

// The depot the ship leaves from: a dome of hangars with a crane, 220 x 220 so it moves like a planet. One frame, twice.
function depot(): string {
	const s = sheet(7801);
	const marks = onAccent(s, () => {
		for (const x0 of [0, 220]) {
			const dome = ellipse(x0 + C, C, R, R, 64);
			dab(s, dome, STEEL);
			loop(s, dome, 1.8);
			for (const r of [80, 52]) loop(s, ellipse(x0 + C, C, r, r, 48), 0.9);
			for (const [x, w] of [[60, 26], [97, 26], [134, 26]]) {
				const door = box(x0 + x!, 22, x0 + x! + w!, 44);
				dab(s, door, YELLOW);
				loop(s, door, 1.2);
				for (let y = 27; y < 44; y += 5) draw(s, [[x0 + x! + 2, y], [x0 + x! + w! - 2, y]], 0.6);
			}
			// The crane that loaded the crates.
			draw(s, [[x0 + 176, 30], [x0 + 176, 6], [x0 + 140, 6]], 1.6);
			draw(s, [[x0 + 142, 6], [x0 + 142, 10]], 0.9);
			loop(s, box(x0 + 137, 10, x0 + 147, 16), 1);
			for (const [x, y] of [[x0 + 50, 60], [x0 + 170, 60], [x0 + 110, 58]] as P[]) dot(s, x, y, 1.2);
		}
	});
	return finish(s, '0 0 440 220', [], marks);
}

write('payload-ships-sky', sky());
write('payload-ships-hold', holdBack());
write('payload-ships-hull', hullFront());
write('payload-ships-flame', flame());
write('payload-ships-wants', wants());
for (const good of ['ice', 'ducks', 'doughnuts'] as Good[]) write(`payload-ships-${good}`, crate(good));
write('payload-ships-dusty', planet(7701, SAND, dunes, dusty));
write('payload-ships-tub', planet(7711, SEA, water, tub));
write('payload-ships-gulp', planet(7721, MOON, craters, gulp));
write('payload-ships-depot', depot());
