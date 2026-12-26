// The library shelf for Elements "One handle for many elements": a two-shelf bookcase, twelve cloth spines with call-number stickers, one with a return slip, the reading desk with its green lamp and book cradle, the open book, and the arrow tabs on the shelf edge.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// One spine's cell is 40 x 182: the book stands on y 170, the board runs 170 to 182.
const CW = 40;
const FLOOR = 170;
const CREAM = '#fbf6ea';
const TAN = '#e0b48a';
const LILAC = '#c9b6e4';
const BRASS = '#e6c46a';

interface Spine {
	fill: string;
	top: number;
	width: number;
	bands: 'gilt' | 'cloth' | 'plain' | 'ribs';
	slip?: boolean;
}

// In call-number order, top shelf then bottom shelf.
const SPINES: Spine[] = [
	{ fill: BLUE, top: 34, width: 34, bands: 'gilt' },
	{ fill: PINK, top: 48, width: 30, bands: 'plain' },
	{ fill: TAN, top: 28, width: 36, bands: 'ribs' },
	{ fill: YELLOW, top: 44, width: 32, bands: 'cloth' },
	{ fill: LILAC, top: 22, width: 36, bands: 'gilt' },
	{ fill: RED, top: 38, width: 33, bands: 'plain' },
	{ fill: GREEN, top: 30, width: 35, bands: 'cloth' },
	{ fill: YELLOW, top: 40, width: 36, bands: 'ribs' },
	{ fill: BLUE, top: 46, width: 31, bands: 'plain', slip: true },
	{ fill: TAN, top: 26, width: 34, bands: 'gilt' },
	{ fill: PINK, top: 36, width: 33, bands: 'cloth' },
	{ fill: GREEN, top: 32, width: 36, bands: 'ribs' },
];

// Twelve spines side by side, 480 x 182, each standing on its floor in its own 40-wide cell.
function spines(): string {
	const s = sheet(6101);
	const paper: P[][] = [];
	const marks: string[] = [];
	SPINES.forEach((spine, i) => {
		const cx = i * CW + CW / 2;
		const [x0, x1] = [cx - spine.width / 2, cx + spine.width / 2];
		const body: P[] = [[x0, FLOOR], [x0, spine.top + 3], [x0 + 3, spine.top], [x1 - 3, spine.top], [x1, spine.top + 3], [x1, FLOOR]];
		const sticker = roundRect(x0 + 3, FLOOR - 40, x1 - 3, FLOOR - 6, 2);
		if (spine.slip) {
			const slip: P[] = [[cx - 7, spine.top + 6], [cx - 6, spine.top - 18], [cx + 8, spine.top - 17], [cx + 7, spine.top + 6]];
			paper.push(slip);
			dab(s, slip, CREAM);
			marks.push(
				onAccent(s, () => {
					loop(s, slip, 1);
					for (const y of [-13, -9, -5]) draw(s, [[cx - 4, spine.top + y], [cx + 5, spine.top + y + 0.3]], 0.6);
				}),
			);
		}
		paper.push(body);
		dab(s, body, spine.fill);
		dab(s, sticker, CREAM);
		marks.push(
			onAccent(s, () => {
				loop(s, body, 1.4);
				loop(s, sticker, 0.9);
				shade(s, [[x1 - 5, spine.top + 4], [x1 - 1, spine.top + 4], [x1 - 1, FLOOR - 1], [x1 - 5, FLOOR - 1]], -0.9, 2.2);
				const head = spine.top + 9;
				if (spine.bands === 'gilt')
					for (const y of [head, head + 4, FLOOR - 48, FLOOR - 44]) draw(s, [[x0 + 2, y], [x1 - 2, y + 0.3]], 0.8);
				if (spine.bands === 'ribs')
					for (const y of [head, head + 18, FLOOR - 50]) {
						draw(s, [[x0 + 1, y], [x1 - 1, y]], 1);
						draw(s, [[x0 + 1, y + 3], [x1 - 1, y + 3]], 1);
					}
				if (spine.bands === 'cloth') for (let y = head; y < FLOOR - 46; y += 5) dot(s, x0 + 4, y, 0.5);
				if (spine.bands === 'plain') draw(s, [[x0 + 2, head], [x1 - 2, head]], 0.8);
			}),
		);
	});
	return finish(s, `0 0 ${CW * 12} 182`, paper, marks.join(''));
}

// The case, 260 x 380: sides, top, back panel and two boards. The spines' grid sits inside at x 10..250, y 10..374.
function bookcase(): string {
	const s = sheet(6201);
	const outer: P[] = [[2, 2], [258, 2], [258, 378], [2, 378]];
	loop(s, outer, 1.8);
	draw(s, [[10, 10], [250, 10]], 1.2);
	draw(s, [[10, 10], [10, 374]], 1.2);
	draw(s, [[250, 10], [250, 374]], 1.2);
	for (const y of [10 + FLOOR, 10 + 182 + FLOOR]) {
		draw(s, [[10, y], [250, y + 0.3]], 1.5);
		draw(s, [[10, y + 12], [250, y + 12]], 1.2);
		for (const x of [40, 120, 200]) draw(s, [[x, y + 4], [x + 30, y + 5], [x + 50, y + 4]], 0.5);
	}
	// The back panel in shadow, seen where a book is missing.
	for (const y of [10, 10 + 182]) shade(s, box(11, y + 1, 249, y + FLOOR - 1), 1.1, 6);
	for (const x of [5, 254]) for (const y of [40, 150, 260, 340]) draw(s, [[x, y], [x + 0.6, y + 22]], 0.5);
	return finish(s, '0 0 260 380', [box(10, 10 + FLOOR, 250, 10 + FLOOR + 12), box(10, 10 + 182 + FLOOR, 250, 10 + 182 + FLOOR + 12)]);
}

// The reading desk, 260 x 90: its top, a green banker's lamp on the left and an empty book cradle.
function desk(): string {
	const s = sheet(6301);
	const shadeShape: P[] = [[22, 26], [30, 12], [68, 12], [76, 26]];
	const base = ellipse(49, 66, 18, 4, 18);
	dab(s, shadeShape, GREEN);
	dab(s, base, BRASS);
	const glow = ellipse(49, 30, 20, 3, 16);
	dab(s, glow, YELLOW);
	const ink = onAccent(s, () => {
		loop(s, shadeShape, 1.4);
		loop(s, base, 1.2);
		loop(s, glow, 0.8);
		shade(s, [[56, 13], [67, 13], [74, 25], [60, 25]], -0.9, 2.2);
	});
	draw(s, [[49, 62], [49, 34]], 1.4);
	draw(s, [[46, 62], [46, 34]], 0.8);
	draw(s, [[60, 34], [60, 44]], 0.9);
	dot(s, 60, 46, 1.6);
	draw(s, [[2, 70], [258, 70.5]], 1.8);
	draw(s, [[2, 78], [258, 78]], 1.2);
	shade(s, box(2, 79, 258, 88), -0.9, 3.2);
	// The cradle: two slanted wings on a little foot.
	const left: P[] = [[112, 66], [118, 38], [176, 50], [176, 66]];
	const right: P[] = [[176, 66], [176, 50], [234, 38], [240, 66]];
	loop(s, left, 1.4);
	loop(s, right, 1.4);
	draw(s, [[116, 66], [236, 66]], 1.1);
	return finish(s, '0 0 260 90', [shadeShape, base, left, right], ink);
}

// The open book on the cradle, 130 x 50, drawn over the cradle from x 111, y 22.
function open(): string {
	const s = sheet(6401);
	const leftPage: P[] = [[4, 44], [8, 8], [64, 18], [64, 48]];
	const rightPage: P[] = [[64, 48], [64, 18], [120, 8], [124, 44]];
	const cover: P[] = [[2, 46], [6, 6], [64, 16], [122, 6], [126, 46], [64, 50]];
	dab(s, cover, BLUE);
	dab(s, leftPage, CREAM);
	dab(s, rightPage, CREAM);
	const ink = onAccent(s, () => {
		loop(s, cover, 1.3);
		loop(s, leftPage, 1.1);
		loop(s, rightPage, 1.1);
		for (let y = 20; y < 44; y += 5) draw(s, [[14, y + (20 - y) * 0.2 - 3], [56, y + 4]], 0.6);
		draw(s, [[64, 18], [64, 48]], 1.2);
		draw(s, arc(64, 18, 8, 3, 180, 360, 8), 0.7);
	});
	return finish(s, '0 0 130 52', [cover], ink);
}

// The arrow tabs pinned under the bottom board, 40 x 40 each, left and right.
function tab(way: -1 | 1): string {
	const s = sheet(way < 0 ? 6501 : 6511);
	const card = roundRect(4, 2, 36, 34, 4);
	dab(s, card, CREAM);
	const ink = onAccent(s, () => {
		loop(s, card, 1.4);
		const tip = 20 + way * 8;
		const back = 20 - way * 7;
		loop(s, [[tip, 18], [back, 10], [back, 26]], 1.4);
		dot(s, 20, 5, 1.4);
	});
	return finish(s, '0 0 40 38', [card], ink);
}

write('el-shelf-spines', spines());
write('el-shelf-case', bookcase());
write('el-shelf-desk', desk());
write('el-shelf-open', open());
write('el-shelf-back', tab(-1));
write('el-shelf-next', tab(1));
