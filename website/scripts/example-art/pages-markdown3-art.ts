// The four Markdown takes of 2026-12-02: a spell book with its wax seals and live charms, a field guide with its lens and beetle, a classroom blackboard with a volcano, a ship's log with a compass.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-markdown3-art.ts
import { GREEN, RED, YELLOW, arc, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const LILAC = '#b9a3d8';
const LEATHER = '#a8735a';
const PAGE = '#fbf3df';

const icon = (name: string, seed: number, size: number, paint: (s: Sheet) => void) => {
	const s = sheet(seed);
	const ink = part(s, () => paint(s));
	save(name, finish(s, `0 0 ${size} ${size}`, [], ink));
};

// The spell book, 200 x 120: leather cover, two cream pages, the ribbon and the spine's shadow.
{
	const s = sheet(20001);
	const cover = roundRect(2, 4, 198, 118, 6);
	const left: P[] = [[8, 10], [98, 8], [100, 112], [10, 114]];
	const right: P[] = [[100, 8], [190, 10], [190, 114], [100, 112]];
	const ink = part(s, () => {
		dab(s, cover, LEATHER);
		loop(s, cover, 1.8);
		dab(s, left, PAGE);
		dab(s, right, PAGE);
		loop(s, left, 1.2);
		loop(s, right, 1.2);
		shade(s, [[92, 9], [100, 8], [100, 112], [94, 112]], 0.2, 1.4);
		shade(s, [[100, 8], [106, 9], [106, 112], [100, 112]], -0.2, 1.6);
		const ribbon: P[] = [[150, 112], [156, 112], [156, 119], [153, 116], [150, 119]];
		dab(s, ribbon, RED);
		loop(s, ribbon, 0.9);
	});
	save('pages-markdown3-book', finish(s, '0 0 200 120', [], ink));
}

// Wax seals for the margin, 22 x 22, each stamped with its charm.
const seal = (name: string, seed: number, colour: string, mark: (s: Sheet) => void) =>
	icon(`pages-markdown3-seal-${name}`, seed, 22, (s) => {
		const wax: P[] = [];
		for (let k = 0; k < 14; k++) {
			const a = (k / 14) * Math.PI * 2;
			const r = k % 2 ? 9.5 : 10.5;
			wax.push([11 + Math.cos(a) * r, 11 + Math.sin(a) * r]);
		}
		dab(s, wax, colour);
		loop(s, wax, 1);
		loop(s, ellipse(11, 11, 7, 7, 18), 0.6);
		mark(s);
	});

seal('cauldron', 20101, RED, (s) => {
	draw(s, arc(11, 11, 5, 4, 0, 180, 10), 1);
	draw(s, [[6, 11], [16, 11]], 0.8);
});
seal('candle', 20111, YELLOW, (s) => {
	loop(s, box(9, 10, 13, 16), 0.8);
	draw(s, [[11, 9.5], [10, 7], [11, 5], [12, 7], [11, 9.5]], 0.8);
});
seal('crystal', 20121, LILAC, (s) => {
	loop(s, ellipse(11, 10, 4.5, 4.5, 14), 0.8);
	draw(s, [[7, 15.5], [15, 15.5]], 0.9);
});

// The live charms on the right page, 40 x 40.
icon('pages-markdown3-cauldron', 20201, 40, (s) => {
	const pot = [...arc(20, 20, 15, 14, 0, 180, 18)] as P[];
	dab(s, pot, '#5a5f66');
	loop(s, [...pot, [5, 20]], 1.4);
	const brew = ellipse(20, 20, 15, 3.5, 20);
	dab(s, brew, GREEN);
	loop(s, brew, 1.1);
	for (const x of [9, 31]) draw(s, [[x, 32], [x - 2, 38]], 1.2);
	draw(s, [[2, 38], [38, 38]], 0.9);
});
icon('pages-markdown3-candle', 20211, 40, (s) => {
	const wax = box(14, 16, 26, 38);
	dab(s, wax, '#f4eee4');
	loop(s, wax, 1.2);
	draw(s, [[14, 20], [17, 23], [17, 26]], 0.7);
	draw(s, [[20, 16], [20, 13]], 0.8);
	draw(s, [[8, 38], [32, 38]], 1);
});
icon('pages-markdown3-flame', 20221, 20, (s) => {
	const flame: P[] = [[10, 19], [5, 13], [7, 8], [10, 1], [13, 8], [15, 13]];
	dab(s, flame, '#f6a65a');
	loop(s, flame, 0.9);
	const core: P[] = [[10, 17], [8, 13], [10, 9], [12, 13]];
	dab(s, core, YELLOW);
});
icon('pages-markdown3-crystal', 20231, 40, (s) => {
	const ball = ellipse(20, 18, 13, 13, 28);
	dab(s, ball, '#d9cdf0');
	loop(s, ball, 1.3);
	draw(s, arc(15, 13, 5, 5, 200, 280, 6), 0.7);
	const stand: P[] = [[10, 30], [30, 30], [33, 37], [7, 37]];
	dab(s, stand, '#c9a27a');
	loop(s, stand, 1.1);
});
icon('pages-markdown3-bubble', 20241, 8, (s) => loop(s, ellipse(4, 4, 3, 3, 10), 0.7));

// The field guide's page, 200 x 120: a paper page with a ruled border, a pressed fern in the corner.
{
	const s = sheet(20301);
	const paper = roundRect(4, 4, 196, 116, 3);
	const ink = part(s, () => {
		dab(s, paper, '#f3ecd6');
		loop(s, paper, 1.5);
		loop(s, roundRect(9, 9, 191, 111, 2), 0.6);
		draw(s, [[170, 104], [186, 86]], 0.8);
		for (let k = 0; k < 6; k++) {
			const x = 172 + k * 2.6;
			const y = 102 - k * 2.9;
			draw(s, [[x, y], [x - 5, y - 2]], 0.6);
			draw(s, [[x, y], [x + 1, y - 5]], 0.6);
		}
	});
	save('pages-markdown3-guide', finish(s, '0 0 200 120', [], ink));
}

// The lens, 60 x 60: a brass ring and a handle to the lower right; the glass is left clear.
icon('pages-markdown3-lens', 20311, 60, (s) => {
	const rim = ellipse(26, 26, 22, 22, 40);
	loop(s, rim, 2.6);
	loop(s, ellipse(26, 26, 19.5, 19.5, 40), 0.8);
	const handle: P[] = [[40, 42], [44, 38], [58, 52], [54, 56]];
	dab(s, handle, LEATHER);
	loop(s, handle, 1.2);
	draw(s, arc(20, 20, 12, 12, 200, 250, 6), 0.8);
});

// The beetle, 30 x 30, seen from above, and its wing cases open for flight.
icon('pages-markdown3-beetle', 20321, 30, (s) => {
	const shell = ellipse(15, 17, 8, 10, 22);
	dab(s, shell, GREEN);
	loop(s, shell, 1.2);
	draw(s, [[15, 7], [15, 27]], 0.8);
	const head = ellipse(15, 6, 4, 3, 12);
	dab(s, head, '#4d5a4a');
	loop(s, head, 0.9);
	for (const side of [-1, 1]) {
		for (const y of [12, 17, 22]) draw(s, [[15 + side * 7.5, y], [15 + side * 12, y - 2], [15 + side * 13.5, y + 1]], 0.7);
		draw(s, [[15 + side * 2, 4], [15 + side * 5, 0.5]], 0.6);
	}
	dot(s, 11, 14, 0.9);
	dot(s, 19, 19, 0.9);
});

// The blackboard, 200 x 110: a wooden frame, a slate-green board, a chalk ledge.
{
	const s = sheet(20401);
	const frame = roundRect(2, 2, 198, 102, 3);
	const slate = box(9, 9, 191, 95);
	const ink = part(s, () => {
		dab(s, frame, '#c9a27a');
		loop(s, frame, 1.6);
		dab(s, slate, '#3f5a4b');
		loop(s, slate, 1.2);
		const ledge = box(20, 102, 180, 108);
		dab(s, ledge, '#c9a27a');
		loop(s, ledge, 1.1);
		for (const x of [40, 52]) loop(s, roundRect(x, 99, x + 9, 102, 1.2), 0.6);
	});
	save('pages-markdown3-board', finish(s, '0 0 200 110', [], ink));
}

// The chalk volcano, 60 x 50, drawn in chalk: a cone, a crater, and its lava once it erupts.
for (const [name, lava] of [['volcano', false], ['volcano-erupt', true]] as const) {
	const s = sheet(20411 + (lava ? 7 : 0));
	const cone: P[] = [[4, 48], [24, 14], [36, 14], [56, 48]];
	const ink = part(s, () => {
		dab(s, cone, '#c4a48a');
		if (lava) {
			const flow: P[] = [[22, 15], [38, 15], [42, 26], [36, 22], [33, 34], [29, 22], [24, 30], [21, 20]];
			dab(s, flow, RED);
			for (const [x, y, r] of [[30, 6, 4], [22, 3, 2.6], [38, 2, 2.4], [30, -2, 2]] as const) {
				dab(s, ellipse(x, y + 4, r, r, 10), '#f6a65a');
				loop(s, ellipse(x, y + 4, r, r, 10), 0.6);
			}
		}
		loop(s, cone, 1.3);
		loop(s, ellipse(30, 14, 6, 1.6, 12), 0.8);
	});
	save(`pages-markdown3-${name}`, finish(s, '0 -6 60 56', [], ink));
}

// The ship's log, 200 x 120: an open logbook on a chart table, a pencil, a brass dividers.
{
	const s = sheet(20501);
	const table = box(0, 0, 200, 120);
	const log = roundRect(8, 6, 192, 114, 3);
	const ink = part(s, () => {
		dab(s, table, '#c9d8e0');
		for (const x of [40, 100, 160]) {
			draw(s, [[x, 0], [x, 5]], 0.3);
			draw(s, [[x, 115], [x, 120]], 0.3);
		}
		for (const y of [30, 90]) {
			draw(s, [[0, y], [7, y]], 0.3);
			draw(s, [[193, y], [200, y]], 0.3);
		}
		dab(s, log, PAGE);
		loop(s, log, 1.5);
		draw(s, [[100, 7], [100, 113]], 1);
		shade(s, [[96, 7], [100, 7], [100, 113], [96, 113]], 0.2, 1.2);
		for (let y = 22; y < 110; y += 9) {
			draw(s, [[14, y], [94, y]], 0.25);
			draw(s, [[106, y], [186, y]], 0.25);
		}
		const pencil: P[] = [[150, 110], [190, 100], [191, 102], [151, 112]];
		dab(s, pencil, YELLOW);
		loop(s, pencil, 0.8);
	});
	save('pages-markdown3-log', finish(s, '0 0 200 120', [], ink));
}

// The compass, 50 x 50: the brass bowl and its card with the points; the needle is its own drawing.
icon('pages-markdown3-compass', 20511, 50, (s) => {
	const bowl = ellipse(25, 25, 23, 23, 40);
	dab(s, bowl, '#e8c35a');
	loop(s, bowl, 1.6);
	const card = ellipse(25, 25, 18, 18, 40);
	dab(s, card, '#fbf6ea');
	loop(s, card, 0.9);
	for (let k = 0; k < 16; k++) {
		const a = (k / 16) * Math.PI * 2;
		const r0 = k % 4 === 0 ? 12 : 15;
		draw(s, [[25 + Math.cos(a) * r0, 25 + Math.sin(a) * r0], [25 + Math.cos(a) * 17.5, 25 + Math.sin(a) * 17.5]], k % 4 === 0 ? 0.9 : 0.5);
	}
});
icon('pages-markdown3-needle', 20521, 50, (s) => {
	const north: P[] = [[25, 9], [28, 25], [22, 25]];
	const south: P[] = [[25, 41], [28, 25], [22, 25]];
	dab(s, north, RED);
	dab(s, south, '#9aa0a8');
	loop(s, north, 0.9);
	loop(s, south, 0.9);
	dot(s, 25, 25, 1.4);
});

