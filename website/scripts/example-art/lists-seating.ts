// The seating plan for the Lists drag and drop sample, seen from above: the hall with three round tables and the buffet, the guests' faces, their name cards, the centrepiece, the Reserved card and the planner's clipboard.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The hall is 240 x 384. Tables sit at (62, 62), (178, 62) and (62, 182) with a cloth of radius 30 and four stools on the diagonals; the buffet runs x 128 to 176, y 126 to 236; the waiting rug runs y 248 to 358.
const TABLES: P[] = [
	[62, 62],
	[178, 62],
	[62, 182],
];
const CLOTH = 30;
const LILAC = '#c3b1e1';
const CREAM = '#fbf6ea';
const BROWN = '#c9a27a';
const WILT = '#a8916c';

function hall(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';

	// Floorboards, faint, broken where furniture stands on them.
	const clear = ([x, y]: P) =>
		TABLES.every(([cx, cy]) => Math.hypot(x - cx, y - cy) > 50) && !(x > 124 && x < 180 && y > 122 && y < 240) && !(y > 240 && y < 366);
	for (let y = 12; y < 384; y += 22) {
		let run: P[] = [];
		for (let x = 0; x <= 240; x += 2) {
			if (clear([x, y])) run.push([x, y + x * 0.002]);
			else {
				if (run.length > 3) draw(s, run, 0.35);
				run = [];
			}
		}
		if (run.length > 3) draw(s, run, 0.35);
		for (let x = ((y / 22) % 2) * 37 + 20; x < 240; x += 74) if (clear([x, y - 11])) draw(s, [[x, y - 22 + 3], [x, y - 3]], 0.3);
	}

	// The three tables: stools first, then the cloth over the table edge.
	for (const [cx, cy] of TABLES) {
		for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as P[]) {
			const sx = cx + dx * 37;
			const sy = cy + dy * 37;
			const stool = ellipse(sx, sy, 9, 9, 20);
			paper.push(stool);
			loop(s, stool, 1.2);
			loop(s, ellipse(sx, sy, 5.5, 5.5, 14), 0.6);
			shade(s, arc(sx, sy, 9, 9, -20, 110, 8).concat([[sx, sy]]), -0.9, 2);
		}
		const cloth = ellipse(cx, cy, CLOTH, CLOTH, 48);
		paper.push(cloth);
		loop(s, cloth, 1.6);
		loop(s, ellipse(cx, cy, CLOTH - 4, CLOTH - 4, 40), 0.5);
		for (let i = 0; i < 12; i++) {
			const a = (i * Math.PI) / 6;
			draw(s, [[cx + Math.cos(a) * (CLOTH - 4), cy + Math.sin(a) * (CLOTH - 4)], [cx + Math.cos(a) * (CLOTH - 0.5), cy + Math.sin(a) * (CLOTH - 0.5)]], 0.45);
		}
		shade(s, arc(cx, cy, CLOTH, CLOTH, -10, 100, 14).concat(arc(cx, cy, CLOTH - 5, CLOTH - 5, 100, -10, 14)), -0.9, 2.2);
	}

	// The buffet: a long table with a cake, a roast, a salad and the punch.
	const buffet = roundRect(128, 126, 176, 236, 3);
	paper.push(buffet);
	loop(s, buffet, 1.7);
	shade(s, box(172, 130, 176, 234), -0.9, 1.6);
	draw(s, [[132, 132], [132, 230]], 0.4);

	const cake = ellipse(152, 146, 13, 13, 28);
	dab(s, cake, PINK);
	marks += onAccent(s, () => {
		loop(s, cake, 1.2);
		loop(s, ellipse(152, 146, 8.5, 8.5, 22), 0.9);
		loop(s, ellipse(152, 146, 4, 4, 12), 0.8);
		for (let i = 0; i < 10; i++) {
			const a = (i * Math.PI) / 5;
			dot(s, 152 + Math.cos(a) * 10.8, 146 + Math.sin(a) * 10.8, 0.7);
		}
	});

	const platter = ellipse(152, 176, 15, 11, 28);
	paper.push(platter);
	loop(s, platter, 1.1);
	const roast = ellipse(152, 176, 9, 6.5, 22);
	dab(s, roast, BROWN);
	marks += onAccent(s, () => {
		loop(s, roast, 1.1);
		draw(s, [[146, 173], [150, 171]], 0.6);
		draw(s, [[152, 180], [157, 178]], 0.6);
	});
	for (const side of [-1, 1]) {
		const leg = ellipse(152 + side * 11, 172, 3, 2.2, 10);
		dab(s, leg, BROWN);
		marks += onAccent(s, () => loop(s, leg, 0.8));
	}

	const salad = ellipse(152, 204, 10, 10, 24);
	paper.push(salad);
	loop(s, salad, 1.1);
	for (const [x, y] of [[148, 200], [155, 201], [150, 208], [157, 207], [152, 204]] as P[]) {
		const leaf = ellipse(x, y, 3, 2.2, 10);
		dab(s, leaf, GREEN);
		marks += onAccent(s, () => loop(s, leaf, 0.6));
	}

	const punch = ellipse(152, 225, 8, 8, 20);
	dab(s, punch, RED);
	marks += onAccent(s, () => {
		loop(s, punch, 1);
		draw(s, [[152, 225], [163, 219]], 0.9);
		loop(s, ellipse(152, 225, 3, 3, 10), 0.6);
	});

	// The rug where guests wait to be seated.
	const rug = roundRect(4, 248, 236, 358, 6);
	paper.push(rug);
	loop(s, rug, 1.6);
	loop(s, roundRect(9, 253, 231, 353, 4), 0.6);
	for (let x = 8; x <= 232; x += 6) {
		draw(s, [[x, 358], [x + 0.4, 362]], 0.4);
		draw(s, [[x, 248], [x - 0.4, 244]], 0.4);
	}
	shade(s, box(10, 350, 230, 353), -0.9, 1.4);

	return finish(s, '0 0 240 384', paper, marks);
}

// Seven guests, 50 x 40 cells: rows are pleased, scowling and munching.
type Face = {
	hair: 'bald' | 'beard' | 'bun' | 'long' | 'messy' | 'bunches' | 'bob';
	accent: string;
	extra?: 'moustache' | 'glasses' | 'cap' | 'pearls' | 'earrings' | 'bow' | 'freckles' | 'shades';
	more?: 'moustache' | 'glasses' | 'cap';
};
const FACES: Face[] = [
	{ hair: 'bald', accent: BLUE, extra: 'moustache', more: 'glasses' },
	{ hair: 'beard', accent: GREEN, extra: 'cap' },
	{ hair: 'bun', accent: LILAC, extra: 'pearls', more: 'glasses' },
	{ hair: 'long', accent: PINK, extra: 'earrings' },
	{ hair: 'messy', accent: YELLOW, extra: 'bow' },
	{ hair: 'bunches', accent: RED, extra: 'freckles' },
	{ hair: 'bob', accent: BLUE, extra: 'shades' },
];

function face(s: Sheet, paper: P[][], f: Face, ox: number, oy: number, mood: number): string {
	let marks = '';
	const cx = ox + 25;
	const cy = oy + 18;
	const [rx, ry] = [11.5, 13];

	// Shoulders in the guest's colour.
	const top: P[] = [[cx - 19, oy + 40], [cx - 16, oy + 33], [cx - 6, oy + 29.5], [cx + 6, oy + 29.5], [cx + 16, oy + 33], [cx + 19, oy + 40]];
	dab(s, top, f.accent);
	marks += onAccent(s, () => {
		loop(s, top, 1);
		if (f.extra === 'bow') {
			loop(s, [[cx, oy + 31.5], [cx - 5, oy + 29], [cx - 5, oy + 34], [cx, oy + 31.5], [cx + 5, oy + 29], [cx + 5, oy + 34]], 0.8);
		} else draw(s, arc(cx, oy + 30, 4.5, 2.4, 10, 170, 6), 0.7);
		if (f.extra === 'pearls') for (let i = 0; i < 7; i++) dot(s, cx - 6 + i * 2, oy + 31.6 + Math.sin((i / 6) * Math.PI) * 1.6, 0.75);
	});

	if (f.hair === 'long') {
		for (const side of [-1, 1]) {
			const fall: P[] = [[cx + side * 11, cy - 7], [cx + side * 15.5, cy + 4], [cx + side * 15, cy + 15], [cx + side * 9, cy + 13], [cx + side * 11.5, cy + 2]];
			draw(s, fall.slice(0, 4), 1.1);
			shade(s, fall, 1.2, 1.6);
		}
	}
	if (f.hair === 'bunches')
		for (const side of [-1, 1]) {
			const tuft = ellipse(cx + side * 15, cy - 4, 4, 5.5, 12);
			loop(s, tuft, 1);
			shade(s, tuft, 1.2, 1.6);
		}
	if (f.hair === 'bun') {
		const bun = ellipse(cx, cy - 15, 6, 4.5, 14);
		paper.push(bun);
		loop(s, bun, 1);
		for (const dx of [-3, 0, 3]) draw(s, arc(cx + dx, cy - 15, 2, 3, 200, 340, 5), 0.5);
	}

	const head = ellipse(cx, cy, rx, ry, 30);
	paper.push(head);
	loop(s, head, 1.2);
	for (const side of [-1, 1]) draw(s, arc(cx + side * (rx + 0.6), cy + 1, 2.2, 3.4, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 6), 0.8);

	if (f.hair === 'bald') {
		for (const side of [-1, 1]) for (const lift of [0, 3.5]) draw(s, [[cx + side * (rx - 1), cy - 3 - lift], [cx + side * (rx + 2.5), cy - 5 - lift], [cx + side * (rx + 1), cy - 7.5 - lift]], 0.8);
		draw(s, arc(cx - 3, cy - 9, 3, 1.4, 200, 320, 5), 0.5);
	}
	if (f.hair === 'beard' || f.hair === 'messy' || f.hair === 'bob' || f.hair === 'long' || f.hair === 'bunches') {
		const lift = f.hair === 'messy' ? 3 : 1.5;
		const crown = arc(cx, cy, rx + 1.5, ry + lift, 186, 354, 14);
		const fringe: P[] = f.hair === 'bob' ? [[cx + rx + 1, cy + 3], [cx + rx, cy - 6], [cx + 4, cy - 9], [cx - 6, cy - 8], [cx - rx, cy - 5], [cx - rx - 1, cy + 3]] : [[cx + rx, cy - 5], [cx + 4, cy - 9], [cx - 5, cy - 8.5], [cx - rx, cy - 5]];
		draw(s, crown, 1.1);
		draw(s, fringe, 0.9);
		shade(s, crown.concat(fringe), 1.2, 1.6);
		if (f.hair === 'messy') for (const i of [-2, 0, 2]) draw(s, [[cx + i * 3.5, cy - ry - 2], [cx + i * 4.5 + 1.5, cy - ry - 6]], 0.8);
	}
	if (f.hair === 'bun') draw(s, [[cx + rx, cy - 3], [cx + 5, cy - 10], [cx - 5, cy - 10], [cx - rx, cy - 3]], 0.9);

	// Eyes and brows by mood.
	const ey = cy - 1.5;
	for (const side of [-1, 1]) {
		const x = cx + side * 4.6;
		if (f.extra === 'shades') continue;
		if (mood === 1) {
			draw(s, [[x - side * 4, ey - 5.5], [x + side * 2.5, ey - 3]], 1.2);
			dot(s, x, ey, 1.05);
		} else if (mood === 2) {
			draw(s, arc(x, ey + 0.6, 2.4, 1.6, 200, 340, 5), 0.85);
		} else {
			dot(s, x, ey, 1.05);
			draw(s, arc(x, ey - 4.5, 3, 1.3, 200, 340, 5), 0.7);
		}
	}
	if (f.extra === 'glasses' || f.more === 'glasses') {
		for (const side of [-1, 1]) loop(s, ellipse(cx + side * 4.6, ey, 3.6, 3.2, 14), 0.7);
		draw(s, [[cx - 1, ey - 0.5], [cx + 1, ey - 0.5]], 0.6);
	}
	if (f.extra === 'shades') {
		const lens = [ellipse(cx - 4.6, ey, 4, 3, 14), ellipse(cx + 4.6, ey, 4, 3, 14)];
		for (const l of lens) dab(s, l, '#3b302a');
		marks += onAccent(s, () => {
			for (const l of lens) loop(s, l, 0.8);
			draw(s, [[cx - 0.8, ey - 0.6], [cx + 0.8, ey - 0.6]], 0.6);
		});
		if (mood === 1) for (const side of [-1, 1]) draw(s, [[cx + side * 8, ey - 5.5], [cx + side * 2, ey - 4]], 1.1);
	}
	draw(s, [[cx - 0.5, ey + 2], [cx - 2, ey + 6.5], [cx + 1, ey + 6.8]], 0.8);

	if (f.extra === 'freckles') for (const side of [-1, 1]) for (const [dx, dy] of [[5, 4], [7, 5.5], [4.5, 6.5]] as P[]) dot(s, cx + side * dx, ey + dy, 0.45);
	if (f.extra === 'earrings') for (const side of [-1, 1]) {
		const ring = ellipse(cx + side * (rx + 1.5), cy + 6, 1.8, 1.8, 8);
		dab(s, ring, YELLOW);
		marks += onAccent(s, () => loop(s, ring, 0.6));
	}
	if (mood !== 1 && f.extra !== 'freckles') {
		const cheek = ellipse(cx - 7, cy + 5, 2.4, 1.6, 10);
		const cheek2 = ellipse(cx + 7, cy + 5, 2.4, 1.6, 10);
		dab(s, cheek, PINK);
		dab(s, cheek2, PINK);
	}

	// The mouth: a smile, a scowl, or full of chicken.
	const my = cy + 8;
	if (f.hair === 'beard') {
		const edge = arc(cx, cy + 2, rx + 0.5, ry + 4, 15, 165, 12);
		draw(s, edge, 1);
		shade(s, edge.concat([[cx + rx - 1, cy + 4], [cx + 6, my + 1], [cx - 6, my + 1], [cx - rx + 1, cy + 4]]), 1.35, 1.7);
	}
	if (mood === 0) draw(s, arc(cx, my - 2, 5, 3, 15, 165, 8), 1);
	if (mood === 1) draw(s, arc(cx, my + 2, 4, 2.2, 200, 340, 7), 1.1);
	if (mood === 2) {
		loop(s, ellipse(cx, my, 2.6, 1.8, 10), 0.8);
		for (const side of [-1, 1]) loop(s, ellipse(cx + side * 6, my - 1, 2.6, 2.2, 10), 0.6);
		const leg: P[] = [[cx + 3, my + 1], [cx + 10, my + 4], [cx + 14, my + 2], [cx + 13, my - 2], [cx + 9, my - 1]];
		dab(s, leg, BROWN);
		marks += onAccent(s, () => {
			loop(s, leg, 0.8);
			draw(s, [[cx + 14, my], [cx + 17, my - 1]], 0.9);
		});
	}
	if (f.extra === 'moustache' || f.more === 'moustache') {
		const tash: P[] = [[cx - 7, my - 3.6], [cx - 3, my - 5.6], [cx, my - 4.8], [cx + 3, my - 5.6], [cx + 7, my - 3.6], [cx + 3, my - 4.2], [cx, my - 3.8], [cx - 3, my - 4.2]];
		draw(s, tash, 1);
		shade(s, tash, 1.2, 1);
	}
	if (f.extra === 'cap') {
		const cap: P[] = [[cx - rx - 1.5, cy - 4], [cx - rx + 1, cy - 12], [cx - 2, cy - 15.5], [cx + rx - 1, cy - 12], [cx + rx + 3.5, cy - 5], [cx + 6, cy - 6.5], [cx - 4, cy - 6.5]];
		dab(s, cap, f.accent);
		marks += onAccent(s, () => {
			loop(s, cap, 1);
			draw(s, [[cx - 4, cy - 7], [cx - 2, cy - 15]], 0.5);
		});
	}
	return marks;
}

function faces(): string {
	const s = sheet(8301);
	const paper: P[][] = [];
	let marks = '';
	for (let mood = 0; mood < 3; mood++) FACES.forEach((f, k) => (marks += face(s, paper, f, k * 50, mood * 40, mood)));
	return finish(s, '0 0 350 120', paper, marks);
}

// The name card under each face, 46 x 14.
function card(): string {
	const s = sheet(8401);
	const c = roundRect(1.5, 1.5, 44.5, 12.5, 1.5);
	loop(s, c, 0.9);
	shade(s, box(2, 11, 44, 12.5), -0.9, 1.2);
	return finish(s, '0 0 46 14', [c]);
}

// The centrepiece, 40 x 40: fresh flowers, then the same bunch wilted with petals on the cloth.
function flowers(): string {
	const s = sheet(8501);
	const paper: P[][] = [];
	let marks = '';
	const heads: P[] = [[20, 12], [11, 20], [29, 20], [15, 29], [26, 29]];
	const bloom = (x: number, y: number, r: number, squash: number): P[] =>
		Array.from({ length: 30 }, (_, i) => {
			const a = (i / 30) * Math.PI * 2;
			const k = r * (0.72 + 0.28 * Math.abs(Math.cos(a * 2.5)));
			return [x + Math.cos(a) * k, y + Math.sin(a) * k * squash] as P;
		});
	for (let f = 0; f < 2; f++) {
		const ox = f * 40;
		if (f) {
			const bowl = ellipse(ox + 20, 21, 8, 8, 22);
			paper.push(bowl);
			loop(s, bowl, 0.9);
		}
		const leaves: [number, number, number][] = f ? [[33, 34, 0.5], [7, 33, -0.5]] : [[34, 12, -0.7], [6, 12, 0.7], [20, 35, 0]];
		for (const [x, y, a] of leaves) {
			const leaf = ellipse(0, 0, 4, 2, 12).map(([px, py]) => [ox + x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)] as P);
			dab(s, leaf, f ? WILT : GREEN);
			marks += onAccent(s, () => loop(s, leaf, 0.5));
		}
		heads.forEach(([x, y], i) => {
			const hx = ox + 20 + (x - 20) * (f ? 1.3 : 1);
			const hy = 21 + (y - 21) * (f ? 1.3 : 1) + (f ? 3 : 0);
			if (f) draw(s, [[ox + 20, 21], [ox + 20 + (hx - ox - 20) * 0.5, hy - 5], [hx, hy - 2.5]], 0.8);
			const head = bloom(hx, hy, f ? 4 : 5.4, f ? 0.55 : 1);
			dab(s, head, f ? WILT : [PINK, YELLOW, LILAC, YELLOW, PINK][i]);
			marks += onAccent(s, () => {
				loop(s, head, f ? 0.8 : 0.6);
				dot(s, hx, hy, f ? 0.7 : 1);
			});
		});
		if (f) for (const [x, y] of [[4, 6], [35, 5], [37, 27], [3, 22]] as P[]) {
			const petal = ellipse(ox + x, y, 1.8, 1.1, 8);
			dab(s, petal, WILT);
			marks += onAccent(s, () => loop(s, petal, 0.45));
		}
	}
	return finish(s, '0 0 80 40', paper, marks);
}

// The folded Reserved card standing on a bare cloth, 48 x 26.
function reserved(): string {
	const s = sheet(8601);
	const front = box(3, 5, 45, 22);
	const back = [[5, 2], [43, 2], [45, 5], [3, 5]] as P[];
	loop(s, back, 0.8);
	loop(s, front, 1.1);
	draw(s, [[4, 5.2], [44, 5.2]], 0.6);
	shade(s, [[3, 22], [45, 22], [46, 24.5], [4, 24.5]], -0.9, 1.2);
	return finish(s, '0 0 48 26', [back, front]);
}

// The planner's clipboard, 48 x 80, with the plan scribbled at the top.
function clipboard(): string {
	const s = sheet(8701);
	const paper: P[][] = [];
	let marks = '';
	const boardShape = roundRect(2, 6, 46, 78, 3);
	dab(s, boardShape, BROWN);
	const sheetShape = box(6, 12, 42, 74);
	dab(s, sheetShape, CREAM);
	marks += onAccent(s, () => {
		loop(s, boardShape, 1.4);
		shade(s, box(42, 10, 46, 76), -0.9, 1.4);
	});
	marks += onAccent(s, () => {
		loop(s, sheetShape, 0.9);
		for (const [x, y] of [[13, 22], [24, 22], [35, 22], [18, 33]] as P[]) loop(s, ellipse(x, y, 4, 4, 12), 0.6);
		draw(s, [[28, 29], [40, 37]], 0.5);
		draw(s, [[28, 37], [40, 29]], 0.5);
		draw(s, [[10, 44], [38, 44]], 0.5);
	});
	const clip = roundRect(15, 2, 33, 12, 2);
	dab(s, clip, '#d8d3c8');
	marks += onAccent(s, () => {
		loop(s, clip, 1.1);
		loop(s, ellipse(24, 5, 3, 1.6, 10), 0.6);
	});
	return finish(s, '0 0 48 80', paper, marks);
}

write('ls-seating-hall', hall());
write('ls-seating-faces', faces());
write('ls-seating-card', card());
write('ls-seating-flowers', flowers());
write('ls-seating-reserved', reserved());
write('ls-seating-clipboard', clipboard());
