// The shape sorter for the Lists drag and drop sample: a playroom, a toy box with four holes over a clear window, the loose shapes, a cobweb and the grown-up watching.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 345. The box front spans x 12 to 228 and y 64 to 188, in four columns of 54; its holes sit on y 88 and its window runs y 110 to 182. The floor is y 196.
const FLOOR = 196;
const COL = 54;
const LEFT = 12;
const HOLE_Y = 88;
const LILAC = '#c3b1e1';
const ORANGE = '#f6b26b';
const COLOURS = [YELLOW, PINK, GREEN, BLUE, LILAC, ORANGE];
const EDGES = ['#d9b23a', '#d282a0', '#6c9a58', '#5d8db6', '#9d8bbd', '#cf8c4a'];

const star = (cx: number, cy: number, r: number, inner = 0.45): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const k = i % 2 ? r * inner : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});
const triangle = (cx: number, cy: number, r: number): P[] => [[cx, cy - r], [cx + r * 1.08, cy + r * 0.8], [cx - r * 1.08, cy + r * 0.8]];
const moon = (cx: number, cy: number, r: number): P[] => [...arc(cx, cy, r, r, 180, 360, 14), [cx + r, cy + r * 0.25], [cx - r, cy + r * 0.25]];
const cross = (cx: number, cy: number, r: number): P[] => {
	const t = r * 0.38;
	return [[cx - t, cy - r], [cx + t, cy - r], [cx + t, cy - t], [cx + r, cy - t], [cx + r, cy + t], [cx + t, cy + t], [cx + t, cy + r], [cx - t, cy + r], [cx - t, cy + t], [cx - r, cy + t], [cx - r, cy - t], [cx - t, cy - t]];
};
const outlines: ((cx: number, cy: number, r: number) => P[])[] = [
	(cx, cy, r) => box(cx - r * 0.86, cy - r * 0.86, cx + r * 0.86, cy + r * 0.86),
	(cx, cy, r) => ellipse(cx, cy, r, r, 24),
	triangle,
	(cx, cy, r) => star(cx, cy, r * 1.12),
	moon,
	cross,
];

// The room, the box with its holes and window, and the tray, all one layer.
function room(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	const dark: P[][] = [];

	// The floor and the skirting.
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.6);
	draw(s, [[0, 150], [10, 150]], 0.9);
	draw(s, [[230, 150], [240, 150]], 0.9);

	// A child's sun drawing taped to the wall, top left.
	const page = box(14, 10, 52, 44);
	paper.push(page);
	loop(s, page, 1);
	const sunDisc = ellipse(33, 27, 7, 7, 14);
	dab(s, sunDisc, YELLOW);
	const sunInk = onAccent(s, () => loop(s, sunDisc, 1));
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4;
		draw(s, [[33 + Math.cos(a) * 10, 27 + Math.sin(a) * 10], [33 + Math.cos(a) * 14, 27 + Math.sin(a) * 14]], 0.8);
	}
	for (const [x, y] of [[14, 10], [52, 10]] as P[]) draw(s, [[x - 4, y - 2], [x + 4, y + 2]], 2.2);

	// The lid's lip and the box front.
	const lid = roundRect(6, 56, 234, 66, 2);
	const front = box(LEFT, 66, 228, 188);
	paper.push(lid, front);
	loop(s, lid, 1.7);
	loop(s, front, 1.9);
	draw(s, [[LEFT, 188], [LEFT + 2, 192], [226, 192], [228, 188]], 1.2);
	shade(s, box(LEFT + 2, 188, 226, 192), -0.9, 1.6);

	for (const [x0, x1, y] of [[30, 90, 60], [140, 210, 62], [40, 80, 106], [150, 200, 107]] as const) draw(s, [[x0, y], [(x0 + x1) / 2, y - 0.6], [x1, y]], 0.5);

	// The holes, each the outline of its own shape, dark inside.
	for (let k = 0; k < 4; k++) {
		const cx = LEFT + COL * (k + 0.5);
		const hole = outlines[k](cx, HOLE_Y, 12.5);
		dark.push(hole);
		loop(s, hole, 1.6);
		draw(s, hole.slice(0, Math.ceil(hole.length / 2)).map(([x, y]) => [x + 0.6, y + 1.6] as P), 0.6);
	}

	// The clear window, its glare, and the walls between the four bins.
	const window = box(18, 110, 222, 182);
	s.wash += `<path fill="${BLUE}" opacity=".3" d="${pathOf(window, true)}"/>`;
	loop(s, window, 1.4);
	for (let k = 1; k < 4; k++) {
		const x = LEFT + COL * k;
		draw(s, [[x, 110], [x + 0.3, 182]], 1.2);
	}
	draw(s, [[24, 132], [36, 116]], 0.7);
	draw(s, [[24, 140], [42, 116]], 0.7);
	draw(s, [[200, 178], [214, 160]], 0.7);
	for (const x of [LEFT + 4, 224]) draw(s, [[x, 70], [x, 106]], 0.6);

	// The tray on the floor in front.
	const tray = roundRect(4, 200, 236, 340, 8);
	paper.push(tray);
	loop(s, tray, 1.7);
	loop(s, roundRect(9, 205, 231, 335, 6), 0.9);
	shade(s, box(10, 332, 230, 335), -0.9, 1.4);

	return finish(s, '0 0 240 345', paper, sunInk, dark);
}

// The six shapes, a sheet of 40 x 40 cells: square, circle, triangle, star, half-moon, cross. Each is a chunky block with its edge showing below.
function shapes(): string {
	const s = sheet(7301);
	let marks = '';
	outlines.forEach((outline, k) => {
		const cx = k * 40 + 20;
		const face = outline(cx, 19, 15);
		const edge = face.map(([x, y]) => [x, y + 3.2] as P);
		dab(s, edge, EDGES[k]);
		dab(s, face, COLOURS[k]);
		marks += onAccent(s, () => {
			loop(s, edge, 1.5);
			loop(s, face, 1.6);
			const shine = face.slice(0, 3).map(([x, y]) => [cx + (x - cx) * 0.55, 19 + (y - 19) * 0.55] as P);
			draw(s, shine, 0.7);
		});
	});
	return finish(s, '0 0 240 40', [], marks);
}

// A cobweb across a bin's top corner, 40 x 40.
function cobweb(): string {
	const s = sheet(7501);
	const spokes: P[] = [[0, 34], [10, 26], [22, 14], [32, 0]];
	for (const [x, y] of spokes) draw(s, [[0, 0], [x, y]], 0.6);
	for (const r of [8, 16, 24]) {
		const pts: P[] = spokes.map(([x, y]) => {
			const len = Math.hypot(x, y);
			return [(x / len) * r, (y / len) * r];
		});
		const sag: P[] = [];
		for (let i = 0; i < pts.length - 1; i++) {
			const [a, b] = [pts[i], pts[i + 1]];
			sag.push(a, [(a[0] + b[0]) / 2 - r * 0.06, (a[1] + b[1]) / 2 - r * 0.06]);
		}
		sag.push(pts[pts.length - 1]);
		draw(s, sag, 0.55);
	}
	draw(s, [[18, 18], [18, 30]], 0.4);
	dot(s, 18, 31.5, 1.6);
	return finish(s, '0 0 40 40', []);
}

// The grown-up behind the box, a sheet of six 64 x 64 frames, calm to despairing.
function onlooker(): string {
	const s = sheet(7701);
	let marks = '';
	for (let f = 0; f < 6; f++) {
		const ox = f * 64;
		const sink = f === 5 ? 4 : f * 0.5;
		const cx = ox + 32;
		const cy = 30 + sink;
		const shirt: P[] = [[ox + 6, 64], [ox + 10, 52 + sink], [cx - 8, 47 + sink], [cx + 8, 47 + sink], [ox + 54, 52 + sink], [ox + 58, 64]];
		dab(s, shirt, BLUE);
		marks += onAccent(s, () => {
			loop(s, shirt, 1.4);
			draw(s, arc(cx, 47 + sink, 6, 3, 10, 170, 8), 0.9);
		});
		const head = ellipse(cx, cy, 13, 15, 24);
		loop(s, head, 1.5);
		draw(s, [[cx - 13, cy - 4], [cx - 11, cy - 15], [cx - 4, cy - 17], [cx - 2, cy - 12], [cx + 3, cy - 18], [cx + 9, cy - 15], [cx + 13, cy - 5]], 1.3);
		shade(s, [[cx - 13, cy - 5], [cx - 11, cy - 15], [cx - 3, cy - 17], [cx + 3, cy - 18], [cx + 10, cy - 15], [cx + 13, cy - 6], [cx + 6, cy - 10], [cx - 4, cy - 9]], -0.9, 1.5);
		for (const side of [-1, 1]) loop(s, ellipse(cx + side * 13.5, cy + 2, 2, 3, 8), 0.9);

		// Brows climb, then knit in the middle.
		const worry = [0, 1, 2, 3, 3, 3][f];
		for (const side of [-1, 1]) {
			const lift = f === 1 && side === 1 ? 3 : worry;
			const inner = f >= 3 ? 2.5 : 0;
			draw(s, [[cx + side * 9, cy - 5 - lift + inner * 0.3], [cx + side * 3, cy - 5 - lift - inner]], 1);
		}

		// Eyes.
		for (const side of [-1, 1]) {
			const ex = cx + side * 5.5;
			if (f === 5) continue;
			if (f === 2 || f === 4) {
				loop(s, ellipse(ex, cy, 2.6, 2.8, 10), 0.8);
				dot(s, ex, cy + 0.4, 1);
			} else dot(s, ex, cy, 1.3);
		}

		// The mouth: a smile, flat, an o, a frown, a wobble, a wail.
		const my = cy + 8;
		if (f === 0) draw(s, arc(cx, my - 2, 5, 3, 20, 160, 8), 1.1);
		if (f === 1) draw(s, [[cx - 3.5, my], [cx + 3.5, my + 0.4]], 1.1);
		if (f === 2) loop(s, ellipse(cx, my, 1.8, 2.2, 10), 1);
		if (f === 3) draw(s, arc(cx, my + 3, 5, 3, 200, 340, 8), 1.1);
		if (f === 4) draw(s, Array.from({ length: 9 }, (_, i) => [cx - 4 + i, my + 1 + (i % 2 ? -1 : 1) * 0.9] as P), 1);
		if (f === 5) {
			const wail = ellipse(cx, my + 1, 3.6, 2.6, 12);
			dab(s, wail, '#3b302a');
			loop(s, wail, 1);
		}

		// A bead of sweat, then hands.
		if (f === 3) {
			const drop: P[] = [[cx + 15, cy - 9], [cx + 17, cy - 4], [cx + 15, cy - 2.6], [cx + 13, cy - 4]];
			loop(s, drop, 0.8);
		}
		if (f >= 4) {
			const handY = f === 4 ? cy + 6 : cy - 1;
			const handX = f === 4 ? 12 : 7;
			for (const side of [-1, 1]) {
				const hand = ellipse(cx + side * handX, handY, 5, 6.5, 14);
				dab(s, hand, '#fbf6ea');
				marks += onAccent(s, () => {
					loop(s, hand, 1.2);
					for (const dx of [-1.6, 1.6]) draw(s, [[cx + side * handX + dx, handY - 5], [cx + side * handX + dx, handY - 1]], 0.6);
				});
				draw(s, [[cx + side * (handX + 2), handY + 6], [cx + side * (handX + 6), 60]], 1.2);
			}
		}
		if (f === 5) for (const side of [-1, 1]) draw(s, [[cx + side * 4, cy + 4], [cx + side * 5, cy + 9]], 0.7);
	}
	return finish(s, '0 0 384 64', [], marks);
}

write('ls-sorter-room', room());
write('ls-sorter-shapes', shapes());
write('ls-sorter-cobweb', cobweb());
write('ls-sorter-onlooker', onlooker());
