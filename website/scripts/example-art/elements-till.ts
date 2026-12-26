// A receipt as long as your arm, for the Elements "read its real size" take: a corner shop counter with a barcode scanner and a receipt printer, a pack of gum, the scanner's red light, and the paper heaped on the floor in four sizes.
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 240. The counter's top edge is y 92, the floor y 228. The scanner's window is x 12 to 68; the gum rests on its glass, x 16 to 64, y 66 to 92. The printer is x 90 to 234 and its slot, where the paper comes out, is y 86 between x 98 and 226.
const TOP = 92;
const FLOOR = 228;
const WOOD = '#d8b27a';
const PAPER = '#fbf6ea';
const MINT = '#9fd6b4';

function counter(): string {
	const s = sheet(6101);
	let marks = '';

	// The shelf behind the counter with three jars of sweets.
	draw(s, [[2, 40], [238, 40.4]], 1.5);
	draw(s, [[2, 44], [238, 44.2]], 0.8);
	for (const x of [30, 196]) loop(s, [[x - 4, 44], [x + 4, 44], [x, 52]], 1);
	const sweets: [number, string][] = [[100, PINK], [128, YELLOW], [156, GREEN]];
	for (const [x, colour] of sweets) {
		const jar = roundRect(x - 11, 10, x + 11, 40, 4);
		for (let i = 0; i < 6; i++) dab(s, ellipse(x - 6 + (i % 3) * 6, 24 + Math.floor(i / 3) * 7 + (i % 2), 2.8, 2.6, 10), colour);
		marks += onAccent(s, () => {
			for (let i = 0; i < 6; i++) loop(s, ellipse(x - 6 + (i % 3) * 6, 24 + Math.floor(i / 3) * 7 + (i % 2), 2.8, 2.6, 10), 0.6);
		});
		loop(s, jar, 1.3);
		loop(s, roundRect(x - 8, 5, x + 8, 10, 1.5), 1.2);
		draw(s, [[x + 7, 16], [x + 7, 34]], 0.6);
	}

	// The scanner: a tall dark window and the flat glass the gum lies on.
	const window = roundRect(12, 44, 68, 90, 3);
	loop(s, roundRect(8, 40, 72, 92, 4), 1.6);
	loop(s, window, 1.2);
	shade(s, window, -0.9, 1.3);
	draw(s, [[20, 84], [34, 50]], 0.7);
	draw(s, [[26, 84], [40, 50]], 0.5);
	draw(s, [[10, 91], [70, 91]], 1);

	// The printer: body, the lid over the paper roll, a light, and the serrated bar paper tears against.
	const body = roundRect(90, 52, 234, TOP, 5);
	dab(s, body, '#cfc8bb');
	marks += onAccent(s, () => {
		loop(s, body, 1.6);
		draw(s, [[94, 64], [230, 64]], 0.9);
		draw(s, arc(162, 64, 60, 8, 190, 350, 16), 0.7);
		draw(s, [[98, 85], [226, 85]], 1.4);
		const teeth: P[] = [];
		for (let x = 98; x <= 226; x += 4) teeth.push([x, 86.5], [x + 2, 88.5]);
		draw(s, teeth, 0.6);
		loop(s, ellipse(218, 72, 2.4, 2.4, 10), 0.8);
		shade(s, [[214, 54], [232, 54], [232, 84], [214, 84]], -0.9, 2.2);
	});
	dab(s, ellipse(218, 72, 2, 2, 10), GREEN);

	// The counter: its top edge, the front panel of boards, and the floor.
	const top = box(2, TOP, 238, TOP + 6);
	dab(s, top, WOOD);
	marks += onAccent(s, () => {
		loop(s, top, 1.5);
		draw(s, [[30, TOP + 3], [80, TOP + 2.6]], 0.5);
		draw(s, [[150, TOP + 3.2], [210, TOP + 3]], 0.5);
	});
	draw(s, [[6, TOP + 6], [6, FLOOR]], 1.4);
	draw(s, [[234, TOP + 6], [234, FLOOR]], 1.4);
	for (const x of [44, 82]) draw(s, [[x, TOP + 7], [x + 0.4, FLOOR - 1]], 0.6);
	shade(s, box(6, TOP + 6, 92, TOP + 14), -0.9, 2.2);
	draw(s, [[2, FLOOR], [238, FLOOR]], 1.5);
	draw(s, [[2, 235], [238, 234.6]], 0.6);
	for (const x of [20, 120, 190]) draw(s, [[x, FLOOR + 1], [x - 1, 234.5]], 0.5);

	// A wire basket of gum hanging on the counter's front, for later.
	const rack = box(14, 124, 74, 150);
	loop(s, rack, 1.2);
	for (const x of [24, 34, 44, 54, 64]) draw(s, [[x, 124], [x, 150]], 0.5);
	for (let i = 0; i < 4; i++) {
		const pack = roundRect(17 + i * 14, 116, 27 + i * 14, 128, 1.5);
		dab(s, pack, MINT);
		marks += onAccent(s, () => loop(s, pack, 0.9));
	}

	return finish(s, '0 0 240 240', [box(0, 0, 240, 240)], marks);
}

// The pack of gum, 48 x 28: a mint wrapper with a leaf and a pull strip.
function gum(): string {
	const s = sheet(6201);
	const pack = roundRect(2, 3, 46, 26, 3);
	dab(s, pack, MINT);
	const leaf: P[] = [[14, 20], [17, 12], [24, 8], [23, 15], [14, 20]];
	dab(s, leaf, GREEN);
	const marks = onAccent(s, () => {
		loop(s, pack, 1.5);
		draw(s, [[2.5, 8], [45.5, 8]], 0.8);
		loop(s, leaf, 0.9);
		draw(s, [[14, 20], [21, 12]], 0.6);
		for (const x of [30, 33, 36, 39]) draw(s, [[x, 12], [x, 21]], 0.9);
		draw(s, [[29, 23], [41, 23]], 0.6);
		shade(s, [[38, 9], [45, 9], [45, 25], [38, 25]], -0.9, 1.8);
	});
	return finish(s, '0 0 48 28', [], marks);
}

// The scanner's red light across its window, 56 x 22.
function beam(): string {
	const s = sheet(6301);
	const glow = `<path fill="${RED}" opacity=".25" d="M2 2H54V20H2Z"/>`;
	const marks = onAccent(s, () => {
		draw(s, [[6, 4], [50, 18]], 0.9);
		draw(s, [[6, 18], [50, 4]], 0.9);
		draw(s, [[4, 11], [52, 11]], 0.9);
	});
	return finish(s, '0 0 56 22', [], glow + marks.replaceAll('class="oa"', `fill="${RED}"`));
}

// A strip of width `w` along a path, as one closed outline.
function band(points: P[], w: number): P[] {
	const side = (sign: number) =>
		points.map(([x, y], i): P => {
			const [ax, ay] = points[Math.max(0, i - 1)]!;
			const [bx, by] = points[Math.min(points.length - 1, i + 1)]!;
			const len = Math.hypot(bx - ax, by - ay) || 1;
			return [x + (sign * (ay - by) * w) / 2 / len, y + (sign * (bx - ax) * w) / 2 / len];
		});
	return [...side(1), ...side(-1).reverse()];
}

// Paper coiled on the floor where the receipt lands, running left from it along the floor; four sizes side by side, from none to a heap. Each frame is 240 x 60, its floor at y 48.
function pile(): string {
	const s = sheet(6401);
	let marks = '';
	// One coil of paper lying on its side, `turns` loops running left from x0.
	const coil = (x0: number, y0: number, turns: number, r: number, step: number) => {
		const steps = Math.round(turns * 28);
		const path = Array.from({ length: steps + 1 }, (_, i): P => {
			const a = (i / 28) * Math.PI * 2;
			const wobble = r * (1 + Math.sin(i / 11) * 0.12);
			return [x0 - (i / 28) * step - Math.sin(a) * wobble * 0.55, y0 - wobble + Math.cos(a) * wobble];
		});
		const ribbon = band(path, 5);
		dab(s, ribbon, PAPER);
		marks += onAccent(s, () => {
			loop(s, ribbon, 1);
			for (let i = 4; i < path.length - 4; i += 9) {
				const [x, y] = path[i]!;
				draw(s, [[x - 1.2, y], [x + 1.2, y]], 0.4);
			}
		});
	};
	const frames: [number, number, number, number, number][][] = [
		[],
		[[100, 48, 1.6, 12, 14]],
		[[100, 48, 3.4, 14, 16], [86, 30, 1.3, 10, 12]],
		[[100, 48, 5.4, 15, 15], [88, 28, 3.6, 12, 14], [70, 12, 1.4, 9, 12]],
	];
	frames.forEach((coils, i) => {
		for (const [x, y, turns, r, step] of coils) coil(x + i * 240, y, turns, r, step);
	});
	return finish(s, '0 0 960 60', [], marks);
}

write('el-till-counter', counter());
write('el-till-gum', gum());
write('el-till-beam', beam());
write('el-till-pile', pile());
