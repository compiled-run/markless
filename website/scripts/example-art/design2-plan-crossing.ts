// Design choices "the build knows what each value changes" take 1: a pedestrian crossing with its push button, traffic light, walk sign and a walker.
// Run from website/: node --experimental-strip-types scripts/example-art/design2-plan-crossing.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { box, finish, frames, part } from './shared-kit.ts';
import { fill } from './shared-god-kit.ts';

const METAL = '#b7bcc2';
const DARK = '#6b7078';
const HOUSING = '#e2c25a';
const ROAD = '#a9a49a';
const KERB = '#d9d2c3';
const COAT = '#8fc0b8';
const HAT = '#e07a6a';
const SKIN = '#f1d3b3';
const RED = '#ef6b5a';
const GREEN = '#7fd08f';
const WHITE = '#f4f1e8';
const TROUSERS = '#7d8fb3';

// The scene, cropped to 166 x 274 from (14, 2): the near pavement, the road and its zebra, and the pole on the kerb, its light just above the walk sign.
{
	const s = sheet(130501);
	const marks = part(s, () => {
		const road: P[] = [[112, 231], [292, 231], [292, 266], [112, 266]];
		fill(s, road, ROAD);
		for (let x = 126; x < 272; x += 26) {
			const bar: P[] = [[x, 234], [x + 16, 234], [x + 12, 262], [x - 4, 262]];
			fill(s, bar, WHITE);
			loop(s, bar, 0.7);
		}
		loop(s, road, 1.2);
		for (const [x0, x1] of [[0, 112], [292, 360]]) {
			const top: P[] = [[x0, 230], [x1, 230], [x1, 238], [x0, 238]];
			const face: P[] = [[x0, 238], [x1, 238], [x1, 266], [x0, 266]];
			fill(s, top, KERB);
			fill(s, face, KERB);
			loop(s, top, 1.2);
			draw(s, [[x0, 266], [x1, 266]], 1.2);
			shade(s, face, -0.4, 3);
		}
	});
	const signals = part(s, () => {
		// The pole, from the kerb up past the light.
		const pole = box(56, 12, 64, 232);
		fill(s, pole, METAL);
		loop(s, pole, 1.4);
		shade(s, box(60, 12, 64, 232), -1.2, 2.2);
	});
	const boxes = part(s, () => {
		// Traffic light housing with three hooded lamps.
		const head = roundRect(38, 16, 82, 110, 6);
		fill(s, head, HOUSING);
		loop(s, head, 1.6);
		for (const y of [34, 63, 92]) {
			loop(s, ellipse(60, y, 12, 12, 28), 1.1);
			draw(s, arc(60, y - 2, 16, 13, 195, 345, 12), 1.3);
		}
		// Walk sign housing.
		const sign = roundRect(32, 120, 88, 172, 5);
		fill(s, sign, HOUSING);
		loop(s, sign, 1.5);
		loop(s, roundRect(37, 125, 83, 167, 3), 0.9);
		// The push-button box at hand height: an arrow across the road.
		const plate = roundRect(40, 176, 80, 230, 4);
		fill(s, plate, '#9aa1a9');
		loop(s, plate, 1.3);
		draw(s, [[47, 222], [73, 222]], 1);
		draw(s, [[68, 219], [73, 222], [68, 225]], 1);
	});
	write('design2-crossing-scene', finish(s, '14 2 166 274', [], marks + signals + boxes));
}

// The traffic light's lamps, 44 x 94 over the housing: frame 0 green, frame 1 red.
write(
	'design2-crossing-lamps',
	frames(130502, 44, 94, 2, (s, x, i) =>
		part(s, () => {
			const lit = [i === 1 ? RED : DARK, DARK, i === 0 ? GREEN : DARK];
			[18, 47, 76].forEach((y, k) => {
				const lamp = ellipse(x + 22, y, 10, 10, 26);
				fill(s, lamp, lit[k] ?? DARK);
				loop(s, lamp, 0.9);
				if (lit[k] === DARK) shade(s, lamp, -0.9, 2);
				else loop(s, ellipse(x + 19, y - 3, 3, 2.4, 10), 0.6);
			});
		}),
	),
);

/** The little man on the walk sign, at (cx, top), standing or mid-stride. */
function signMan(s: Sheet, cx: number, top: number, walking: boolean, colour: string) {
	fill(s, ellipse(cx, top + 4, 3.4, 3.4, 14), colour);
	loop(s, ellipse(cx, top + 4, 3.4, 3.4, 14), 0.8);
	const body: P[] = walking
		? [[cx - 3, top + 9], [cx + 3, top + 9], [cx + 4, top + 22], [cx - 2, top + 22]]
		: [[cx - 3.5, top + 9], [cx + 3.5, top + 9], [cx + 3, top + 22], [cx - 3, top + 22]];
	fill(s, body, colour);
	loop(s, body, 0.8);
	if (walking) {
		draw(s, [[cx, top + 22], [cx - 6, top + 33]], 2.2);
		draw(s, [[cx + 2, top + 22], [cx + 8, top + 33]], 2.2);
		draw(s, [[cx - 2, top + 11], [cx - 8, top + 19]], 1.8);
		draw(s, [[cx + 3, top + 11], [cx + 8, top + 18]], 1.8);
	} else {
		draw(s, [[cx - 1.5, top + 22], [cx - 2, top + 33]], 2.2);
		draw(s, [[cx + 1.5, top + 22], [cx + 2, top + 33]], 2.2);
		draw(s, [[cx - 4, top + 10], [cx - 5, top + 21]], 1.8);
		draw(s, [[cx + 4, top + 10], [cx + 5, top + 21]], 1.8);
	}
}

// The walk sign's face, 46 x 42 over the housing: frame 0 the red man standing, frame 1 the green man walking.
write(
	'design2-crossing-sign',
	frames(130503, 46, 42, 2, (s, x, i) =>
		part(s, () => {
			const face = roundRect(x + 2, 2, x + 44, 40, 3);
			fill(s, face, '#3b3a36');
			loop(s, face, 0.8);
			signMan(s, x + 23, 4, i === 1, i === 1 ? GREEN : RED);
		}),
	),
);

// The round metal button, 24 x 24.
{
	const s = sheet(130504);
	const marks = part(s, () => {
		const rim = ellipse(12, 12, 10.5, 10.5, 28);
		fill(s, rim, METAL);
		loop(s, rim, 1.2);
		const cap = ellipse(12, 12, 6.5, 6.5, 22);
		fill(s, cap, '#dfe2e5');
		loop(s, cap, 1);
		shade(s, arc(12, 12, 10, 10, 20, 160, 10).concat(arc(12, 12, 7, 7, 160, 20, 10)), -0.6, 1.8);
	});
	write('design2-crossing-button', finish(s, '0 0 24 24', [], marks));
}

// The walker, side on, heading right: 13 frames 64 x 110, frame 0 standing, 1 to 12 one full stride.
write(
	'design2-crossing-walker',
	frames(130505, 64, 110, 13, (s, x, i) => {
		const phase = ((i - 1) / 12) * Math.PI * 2;
		const swing = i === 0 ? 0 : Math.sin(phase);
		const bob = i === 0 ? 0 : -Math.abs(Math.cos(phase)) * 1.6;
		const at = ([px, py]: P): P => [x + px, py + bob];
		const hip: P = [32, 66];
		const shoulder: P = [32, 38];
		const limb = (from: P, length: number, degrees: number): P => [from[0] + Math.sin((degrees * Math.PI) / 180) * length, from[1] + Math.cos((degrees * Math.PI) / 180) * length];
		return part(s, () => {
			for (const side of [-1, 1]) {
				const knee = limb(hip, 18, side * swing * 26);
				const foot = limb(knee, 18, side * swing * 26 - (side * swing < 0 ? 18 * Math.abs(swing) : 0));
				for (const [a, b] of [[hip, knee], [knee, foot]] as const) {
					const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
					const [nx, ny] = [((b[1] - a[1]) / len) * 2.8, (-(b[0] - a[0]) / len) * 2.8];
					const leg: P[] = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
					fill(s, leg.map(at), TROUSERS);
					loop(s, leg.map(at), 0.8);
				}
				const shoe: P[] = [[foot[0] - 3, foot[1] - 1], [foot[0] + 8, foot[1] - 1], [foot[0] + 8, foot[1] + 4], [foot[0] - 3, foot[1] + 4]];
				fill(s, shoe.map(at), DARK);
				loop(s, shoe.map(at), 0.9);
			}
			const coat: P[] = [[24, 34], [40, 34], [44, 74], [20, 74]];
			fill(s, coat.map(at), COAT);
			loop(s, coat.map(at), 1.3);
			draw(s, [[32, 38], [32, 72]].map(at), 0.7);
			const hand = limb(shoulder, 26, -swing * 22);
			draw(s, [shoulder, hand].map(at), 3);
			dot(s, ...at(hand), 2.6);
			const head = ellipse(33, 22, 9, 10, 24).map(at);
			fill(s, head, SKIN);
			loop(s, head, 1.2);
			dot(s, ...at([37, 20]), 1);
			draw(s, [[41.5, 22], [43, 25], [41, 26]].map(at), 0.9);
			const hat: P[] = [...arc(33, 20, 10, 11, 180, 360, 12), [43, 18], [23, 18]];
			fill(s, hat.map(at), HAT);
			loop(s, hat.map(at), 1.1);
			fill(s, ellipse(33, 8, 3, 3, 12).map(at), HAT);
			loop(s, ellipse(33, 8, 3, 3, 12).map(at), 0.8);
		});
	}),
);

