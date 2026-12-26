// Three small planets for the Shared "pages" round 4b: the surfaces (moss, frost, candy) at 160 x 160, the odd things to pick up, a crater, the rocket in layers, the planets in the sky and a field of stars.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-r4b-planets.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, frames, part } from './shared-kit.ts';

const MOSS = '#8fc07a';
const DEEPMOSS = '#6fa35e';
const ICE = '#cfe6f3';
const ICEDEEP = '#a6cde3';
const CANDY = '#f7c6d9';
const LILAC = '#c9b6e4';
const STEEL = '#dfe6ee';
const CREAM = '#fbf6ea';
const W = 160;
const GROUND = 110;

const blob = (s: Sheet, poly: P[], colour: string, w = 1) => {
	dab(s, poly, colour);
	loop(s, poly, w);
};

// The ground: a gentle curve from edge to edge, filled down to the bottom.
function ground(s: Sheet, x: number, colour: string): P[] {
	const top: P[] = Array.from({ length: 33 }, (_, i) => {
		const px = (i / 32) * W;
		return [x + px, GROUND - 6 * Math.sin((px / W) * Math.PI)] as P;
	});
	const land: P[] = [...top, [x + W, 160], [x, 160]];
	dab(s, land, colour);
	draw(s, top, 1.4);
	return top;
}

function stars(s: Sheet, x: number, at: P[]) {
	for (const [sx, sy] of at) {
		draw(s, [[x + sx - 1.8, sy], [x + sx + 1.8, sy]], 0.6);
		draw(s, [[x + sx, sy - 1.8], [x + sx, sy + 1.8]], 0.6);
	}
}

const SKY: P[] = [[8, 52], [30, 40], [48, 62], [70, 44], [88, 60], [96, 34], [20, 76], [56, 84], [80, 78], [150, 48], [140, 30], [100, 92], [36, 100], [12, 98]];

function moss(s: Sheet, x: number): string {
	stars(s, x, SKY);
	return part(s, () => {
		ground(s, x, MOSS);
		for (const [mx, my, r] of [[14, 130, 6], [84, 138, 8], [130, 146, 5], [60, 152, 4]]) {
			const tuft = ellipse(x + mx, my, r * 1.6, r, 14);
			blob(s, tuft, DEEPMOSS, 0.8);
		}
		for (const [mx, h] of [[92, 8], [100, 6], [8, 7]]) {
			const stem: P[] = [[x + mx - 1, GROUND + 8], [x + mx - 1, GROUND + 8 - h], [x + mx + 1, GROUND + 8 - h], [x + mx + 1, GROUND + 8]];
			blob(s, stem, CREAM, 0.6);
			blob(s, [...arc(x + mx, GROUND + 8 - h, 3.4, 3, 180, 360, 8)], LILAC, 0.7);
		}
		shade(s, box(x, 140, x + W, 160), 0.5, 5);
	});
}

function frost(s: Sheet, x: number): string {
	stars(s, x, SKY);
	return part(s, () => {
		ground(s, x, ICE);
		for (const [ix, h, w] of [[10, 18, 6], [20, 11, 5], [88, 14, 5], [96, 22, 6], [104, 10, 4]]) {
			const spike: P[] = [[x + ix - w, GROUND + 4], [x + ix, GROUND + 4 - h], [x + ix + w, GROUND + 4]];
			blob(s, spike, ICEDEEP, 0.9);
			draw(s, [[x + ix, GROUND + 4 - h + 3], [x + ix - 1, GROUND + 1]], 0.5);
		}
		for (const [cx, cy] of [[30, 138], [120, 146], [70, 150]]) draw(s, [[x + cx - 8, cy], [x + cx - 2, cy + 2], [x + cx + 6, cy - 1]], 0.7);
		shade(s, box(x, 142, x + W, 160), 0.5, 6);
	});
}

function candy(s: Sheet, x: number): string {
	stars(s, x, SKY);
	return part(s, () => {
		const top = ground(s, x, CANDY);
		for (let k = 0; k < 9; k++) {
			const sx = x + k * 20 - 4;
			const stripe: P[] = [[sx, 160], [sx + 8, 160], [sx + 22, top[Math.min(32, Math.round(((k * 20 + 18) / W) * 32))][1] + 1], [sx + 14, top[Math.min(32, Math.round(((k * 20 + 10) / W) * 32))][1] + 1]];
			dab(s, stripe, '#fbe3ec');
		}
		draw(s, top, 1.4);
		for (const [lx, r, c] of [[12, 6, LILAC], [92, 7, YELLOW], [102, 4, BLUE]] as const) {
			const lump = ellipse(x + lx, GROUND + 4, r, r * 0.8, 14);
			blob(s, lump, c, 0.9);
			draw(s, arc(x + lx, GROUND + 4, r * 0.5, r * 0.4, 0, 300, 8), 0.6);
		}
	});
}

write('shared-r4b-hop-ground', frames(74101, W, 160, 3, (s, x, i) => [moss, frost, candy][i](s, x)));

// The odd things, 24 x 24 resting on y 23: a glowing mushroom, an ice cube with a fish in it, a striped rock.
write(
	'shared-r4b-hop-things',
	frames(74201, 24, 24, 3, (s, x, i) =>
		part(s, () => {
			if (i === 0) {
				dab(s, ellipse(x + 12, 11, 11, 10, 18), '#fff3a8');
				const stem: P[] = [[x + 9.5, 23], [x + 10, 12], [x + 14, 12], [x + 14.5, 23]];
				blob(s, stem, CREAM, 0.9);
				const cap: P[] = [...arc(x + 12, 13, 10, 9, 180, 360, 16), [x + 18, 14], [x + 6, 14]];
				blob(s, cap, YELLOW, 1.1);
				for (const [sx, sy, r] of [[8, 8, 1.6], [13, 5.6, 1.4], [17, 9, 1.5]]) blob(s, ellipse(x + sx, sy, r, r, 8), CREAM, 0.5);
				return;
			}
			if (i === 1) {
				const cube = roundRect(x + 2, 3, x + 22, 23, 2.5);
				blob(s, cube, ICE, 1.1);
				const fish: P[] = [[x + 6, 13], [x + 10, 10], [x + 15, 11], [x + 17, 13], [x + 20, 10.5], [x + 20, 15.5], [x + 17, 13.4], [x + 15, 15.4], [x + 10, 16]];
				blob(s, fish, '#f4a259', 0.8);
				dot(s, x + 9, 12.4, 0.6);
				draw(s, [[x + 5, 6], [x + 9, 5]], 0.7);
				draw(s, [[x + 18, 20], [x + 20, 18]], 0.6);
				return;
			}
			const rock: P[] = [[x + 3, 22], [x + 2, 15], [x + 6, 7], [x + 13, 4], [x + 20, 8], [x + 22, 16], [x + 21, 22]];
			blob(s, rock, CREAM, 1.1);
			for (const [a, b] of [[[5, 9], [14, 22]], [[10, 5], [20, 21]], [[16, 5], [22, 14]]] as [P, P][]) {
				dab(s, [[x + a[0], a[1]], [x + a[0] + 3, a[1] - 1], [x + b[0] + 1, b[1]], [x + b[0] - 3, b[1]]], RED);
			}
			loop(s, rock, 1.1);
		}),
	),
);

// A crater where a thing was pulled up, 30 x 12.
write(
	'shared-r4b-hop-crater',
	frames(74301, 30, 12, 1, (s, x) =>
		part(s, () => {
			const rim = ellipse(x + 15, 6, 13, 4.6, 20);
			dab(s, rim, '#8a8496');
			loop(s, rim, 1.1);
			draw(s, arc(x + 15, 5, 9, 2.6, 200, 340, 8), 0.7);
			for (const [px, py] of [[3, 2], [27, 3], [6, 10], [25, 10]]) dot(s, x + px, py, 0.7);
		}),
	),
);

// The rocket, 44 x 90 with its feet on y 74: the body with an empty cargo window, the glass over it, the flame under it.
write(
	'shared-r4b-hop-rocket',
	frames(74401, 44, 90, 3, (s, x, i) =>
		part(s, () => {
			if (i === 0) {
				for (const side of [-1, 1]) {
					const fin: P[] = [[x + 22 + side * 12, 50], [x + 22 + side * 20, 66], [x + 22 + side * 20, 74], [x + 22 + side * 12, 66]];
					blob(s, fin, RED, 1.1);
				}
				const body: P[] = [[x + 10, 70], [x + 9, 34], [x + 12, 20], [x + 22, 4], [x + 32, 20], [x + 35, 34], [x + 34, 70]];
				const win = roundRect(x + 12.5, 33, x + 31.5, 60, 3);
				dab(s, body, STEEL);
				loop(s, body, 1.3);
				const nose: P[] = [[x + 13.6, 18], [x + 22, 4], [x + 30.4, 18]];
				blob(s, nose, RED, 1);
				blob(s, ellipse(x + 22, 25.5, 3.6, 3.6, 12), BLUE, 0.9);
				loop(s, win, 1.2);
				blob(s, box(x + 14, 70, x + 30, 74), '#8a8496', 1);
				for (const rx of [17, 22, 27]) dot(s, x + rx, 65.5, 0.6);
				return;
			}
			if (i === 1) {
				const win = roundRect(x + 13.2, 33.7, x + 30.8, 59.3, 2.6);
				s.wash += `<path fill="${BLUE}" opacity=".18" d="M${win.map(([px, py]) => `${px} ${py}`).join('L')}Z"/>`;
				draw(s, [[x + 16, 54], [x + 25, 37]], 1);
				draw(s, [[x + 19, 56], [x + 27, 41]], 0.6);
				return;
			}
			const flame: P[] = [[x + 14, 74], [x + 16, 82], [x + 19, 79], [x + 22, 89], [x + 25, 79], [x + 28, 82], [x + 30, 74]];
			blob(s, flame, '#f4a259', 1);
			blob(s, [[x + 18, 74], [x + 22, 83], [x + 26, 74]], YELLOW, 0.7);
		}),
	),
);

// The planets in the sky, 30 x 30: moss, frost, candy.
write(
	'shared-r4b-hop-worlds',
	frames(74501, 30, 30, 3, (s, x, i) =>
		part(s, () => {
			const ball = ellipse(x + 15, 15, 12, 12, 24);
			blob(s, ball, [MOSS, ICE, CANDY][i], 1.2);
			if (i === 0) for (const [cx, cy, r] of [[10, 11, 3], [18, 19, 4], [20, 9, 2]]) blob(s, ellipse(x + cx, cy, r, r * 0.8, 10), DEEPMOSS, 0.7);
			if (i === 1) {
				draw(s, [[x + 5, 10], [x + 12, 8], [x + 18, 11]], 0.7);
				draw(s, [[x + 9, 20], [x + 16, 18], [x + 24, 21]], 0.7);
				const ring = [...arc(x + 15, 16, 16, 4, 160, 380, 18)];
				draw(s, ring, 1.1);
			}
			if (i === 2) for (const k of [-6, 0, 6]) draw(s, [[x + 8 + k, 5 + Math.abs(k) * 0.3], [x + 22 + k, 25 - Math.abs(k) * 0.3]], 1.6);
		}),
	),
);

// Stars rushing past during a hop, 160 x 160, tiling top to bottom.
{
	const s = sheet(74601);
	const marks = part(s, () => {
		for (let k = 0; k < 40; k++) {
			const sx = (k * 37) % 157 + 2;
			const sy = (k * 61) % 154 + 3;
			const len = 3 + (k % 4) * 3;
			draw(s, [[sx, sy], [sx, sy + len]], 0.8);
		}
	});
	write('shared-r4b-hop-stars', finish(s, '0 0 160 160', [], marks.replaceAll('class="oa"', 'class="st"').replace('<path class="oah"', '<path class="st"')).replace('<style>', '<style>.st{fill:#fbf6ea}'));
}
