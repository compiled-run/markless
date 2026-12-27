// What came up, for the Storage "first visit" sample: a raised bed of bare soil by a shed at dawn, seed packets pinned to the fence, the neighbour leaning over it, and the four plants that come up.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The garden is 240 x 280: fence boards from y 56, the bed's soil from y 176 to 200 over x 44 to 232, the front board to y 250, grass below.
const FENCE = 56;
const WOOD = '#c98f5a';
const SOIL_WASH = '#8a6a4e';
const DAWN = '#f6c79a';
const LEAF = '#8fc07a';
const DEEP_SKIN = '#6e4630';
const GREY_LOCS = '#cfcac0';
const STRAW = '#e8cf8a';

function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

function garden(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';

	// The sun just over the far roofs, and two thin clouds.
	const sun = ellipse(150, 40, 16, 16, 30);
	dab(s, sun, DAWN);
	marks += onAccent(s, () => loop(s, sun, 1.1));
	for (const [x, y, w] of [[60, 18, 30], [196, 26, 24]] as [number, number, number][]) draw(s, [[x, y], [x + w * 0.4, y - 1.2], [x + w, y + 0.3]], 0.8);
	draw(s, [[40, 46], [118, 46.5]], 0.6);
	draw(s, [[184, 47], [240, 46.6]], 0.6);

	// The shed on the left: a board wall, a sloped roof and a window, with a snail climbing it.
	const wall: P[] = [[0, 44], [40, 54], [40, 252], [0, 252]];
	paper.push(wall);
	loop(s, wall, 1.6);
	for (let x = 8; x < 40; x += 8) {
		const top = 44 + x * 0.25 + 2;
		if (x > 10 && x < 32) {
			draw(s, [[x, top], [x, 90]], 0.55);
			draw(s, [[x, 122], [x + 0.3, 252]], 0.55);
		} else draw(s, [[x, top], [x + 0.3, 252]], 0.55);
	}
	const roof: P[] = [[-2, 38], [46, 50], [46, 56], [-2, 44]];
	dab(s, roof, '#9a9080');
	marks += onAccent(s, () => loop(s, roof, 1.4));
	const pane = box(10, 92, 32, 120);
	dab(s, pane, '#c9dff0');
	marks += onAccent(s, () => {
		loop(s, pane, 1.2);
		draw(s, [[21, 92], [21, 120]], 0.8);
		draw(s, [[10, 106], [32, 106]], 0.8);
	});
	shade(s, [[30, 56], [40, 56], [40, 250], [30, 250]], -0.9, 2.4);
	const shell = ellipse(22, 168, 4.6, 4.2, 18);
	dab(s, shell, '#d9b48a');
	marks += onAccent(s, () => {
		loop(s, shell, 1);
		draw(s, arc(22, 168, 2.4, 2.2, 0, 300, 10), 0.6);
	});
	draw(s, [[16, 173], [28, 173], [30, 170], [32, 167]], 1);
	draw(s, [[30, 168], [31, 164]], 0.5);
	draw(s, [[32, 167], [34, 164]], 0.5);
	draw(s, [[12, 174], [8, 180], [9, 190]], 0.4);

	// The fence: boards side by side, two rails, a post every few boards.
	const fence = box(40, FENCE, 240, 176);
	paper.push(fence);
	draw(s, [[40, FENCE], [240, FENCE + 0.3]], 1.4);
	for (let x = 40; x <= 240; x += 16) draw(s, [[x, FENCE], [x + 0.3, 176]], x % 64 === 40 ? 1.2 : 0.7);
	for (const y of [66, 150]) {
		draw(s, [[40, y], [240, y + 0.3]], 1);
		draw(s, [[40, y + 5], [240, y + 5.2]], 0.6);
	}
	shade(s, box(40, 152, 240, 175), -0.9, 3.4);

	// The bed: its back edge at y 176, the soil, the front board in two planks, corner posts.
	const soil: P[] = [[46, 176], [230, 176], [234, 200], [42, 200]];
	dab(s, soil, SOIL_WASH);
	marks += onAccent(s, () => {
		for (const [x, y] of [[60, 186], [84, 192], [110, 183], [150, 190], [176, 184], [204, 193], [222, 182], [128, 195], [96, 188], [214, 187]] as P[]) dot(s, x, y, 0.8);
		draw(s, [[46, 176], [230, 176]], 1.2);
	});
	const front = box(40, 198, 236, 250);
	dab(s, front, WOOD);
	marks += onAccent(s, () => {
		loop(s, front, 1.6);
		draw(s, [[40, 224], [236, 224.4]], 1);
		for (const [x, y] of [[70, 210], [160, 214], [110, 236], [206, 238]] as P[]) draw(s, arc(x, y, 5, 1.6, 200, 340, 6), 0.5);
		for (const x of [40, 228]) shade(s, box(x, 198, x + 8, 250), -0.9, 1.8);
	});

	// The grass and a watering can by the shed door.
	draw(s, [[0, 252], [240, 252.4]], 1.8);
	for (let x = 4; x < 240; x += 9) draw(s, [[x, 252], [x + 1.5, 246 + (x % 3)], [x + 3, 252]], 0.6);
	const can: P[] = [[4, 244], [30, 244], [28, 272], [6, 272]];
	dab(s, can, '#8fc0b8');
	marks += onAccent(s, () => {
		loop(s, can, 1.4);
		draw(s, arc(17, 244, 10, 9, 180, 360, 12), 1.3);
		draw(s, [[30, 262], [42, 240], [44, 236]], 1.6);
		loop(s, roundRect(41, 232, 48, 238, 1.5), 1);
		draw(s, [[6, 256], [28, 256]], 0.6);
	});
	for (let x = 0; x < 240; x += 13) draw(s, [[x, 266 + (x % 5)], [x + 3, 264 + (x % 5)]], 0.5);
	return finish(s, '0 0 240 280', paper, marks);
}

// A packet, 78 x 120 per frame: a drawing pin, the picture in a window, the name strip and the sowing chart with its months shaded.
const SEEDS = ['Tomato', 'Sunflower', 'Sweet pea', 'Chilli'] as const;
const SOWN: Record<(typeof SEEDS)[number], number[]> = {
	Tomato: [1, 2, 3],
	Sunflower: [3, 4],
	'Sweet pea': [0, 1, 2, 9],
	Chilli: [0, 1, 2],
};

function tomato(s: Sheet, x: number, y: number, r: number) {
	const fruit = ellipse(x, y, r, r * 0.88, 18);
	dab(s, fruit, RED);
	loop(s, fruit, 1);
	for (let k = 0; k < 5; k++) {
		const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
		draw(s, [[x, y - r * 0.8], [x + Math.cos(a) * r * 0.5, y - r * 0.8 + Math.sin(a) * r * 0.3]], 0.7);
	}
}

function sunflower(s: Sheet, x: number, y: number, r: number) {
	for (let k = 0; k < 12; k++) {
		const a = (k / 12) * Math.PI * 2;
		const tip: P = [x + Math.cos(a) * r, y + Math.sin(a) * r];
		const side = (d: number): P => [x + Math.cos(a + d) * r * 0.45, y + Math.sin(a + d) * r * 0.45];
		const petal = [side(-0.28), tip, side(0.28)];
		dab(s, petal, YELLOW);
		loop(s, petal, 0.7);
	}
	const disc = ellipse(x, y, r * 0.45, r * 0.45, 16);
	dab(s, disc, '#8a5a3a');
	loop(s, disc, 0.9);
	for (const [dx, dy] of [[-1, -1], [1, 0.5], [0, 1.2], [-1.2, 0.8], [1, -1.2]] as P[]) dot(s, x + dx * r * 0.18, y + dy * r * 0.18, 0.35);
}

function pea(s: Sheet, x: number, y: number, r: number) {
	for (const [dx, dy, k] of [[-0.5, -0.2, 1], [0.5, -0.2, 1], [0, 0.35, 0.8]] as [number, number, number][]) {
		const wing = ellipse(x + dx * r, y + dy * r, r * 0.55 * k, r * 0.5 * k, 14);
		dab(s, wing, PINK);
		loop(s, wing, 0.8);
	}
	draw(s, [[x, y + r * 0.6], [x - r * 0.2, y + r * 1.3]], 0.8);
}

function chilli(s: Sheet, x: number, y: number, r: number) {
	const pod: P[] = [[x - r * 0.3, y - r], [x + r * 0.35, y - r * 0.9], [x + r * 0.3, y], [x - r * 0.1, y + r * 0.9], [x - r * 0.4, y + r * 1.2], [x - r * 0.3, y + r * 0.5], [x - r * 0.45, y - r * 0.3]];
	dab(s, pod, RED);
	loop(s, pod, 1);
	draw(s, [[x, y - r], [x + r * 0.2, y - r * 1.5], [x + r * 0.5, y - r * 1.6]], 1);
}

const PICTURE = { Tomato: tomato, Sunflower: sunflower, 'Sweet pea': pea, Chilli: chilli };
const PACKET_WASH = { Tomato: '#f3c4b8', Sunflower: '#f6e2a0', 'Sweet pea': '#f3cfe0', Chilli: '#cfe4c0' };

function packets(): string {
	const s = sheet(8301);
	let marks = '';
	SEEDS.forEach((seed, k) => {
		const x0 = k * 78;
		marks += part(s, () => {
			const paper = box(x0 + 4, 9, x0 + 74, 114);
			dab(s, paper, PACKET_WASH[seed]);
			loop(s, paper, 1.6);
			draw(s, [[x0 + 4, 20], [x0 + 74, 20.6]], 0.9);
			const window = roundRect(x0 + 12, 27, x0 + 66, 78, 7);
			dab(s, window, '#fbf6ea');
			loop(s, window, 1.2);
			PICTURE[seed](s, x0 + 39, 52, seed === 'Sunflower' ? 19 : 13);
			// The sowing chart: twelve months, the sowing ones hatched.
			for (let m = 0; m < 12; m++) {
				const mx = x0 + 10 + m * 5;
				if (SOWN[seed].includes(m)) for (const dx of [1.2, 2.8, 4.2]) draw(s, [[mx + dx - 1, 101], [mx + dx, 92]], 0.5);
				if (m) draw(s, [[mx, 91], [mx, 102]], 0.4);
			}
			loop(s, box(x0 + 10, 91, x0 + 70, 102), 0.9);
			draw(s, [[x0 + 12, 86], [x0 + 44, 86.4]], 0.7);
			const pin = ellipse(x0 + 39, 12, 4.5, 4.5, 12);
			dab(s, pin, '#9a9080');
			loop(s, pin, 1);
		});
	});
	return finish(s, '0 0 312 120', [], marks);
}

// The seed leaves every plant starts with: two plain ovals at the base of the stem.
function seedLeaves(s: Sheet, x: number, y: number) {
	for (const side of [-1, 1]) {
		const leaf = ellipse(x + side * 5, y - 4, 4.6, 2, 12);
		dab(s, leaf, LEAF);
		loop(s, leaf, 0.8);
	}
	draw(s, [[x, y], [x, y - 4]], 0.9);
}

function leaf(s: Sheet, x: number, y: number, side: number, size = 6, notched = false) {
	const tip: P = [x + side * size * 1.6, y - size * 0.5];
	const shape: P[] = notched
		? [[x, y], [x + side * size * 0.6, y - size * 0.7], [x + side * size * 0.9, y - size * 0.3], [x + side * size * 1.2, y - size * 0.9], tip, [x + side * size * 0.8, y + size * 0.3]]
		: [[x, y], [x + side * size * 0.8, y - size * 0.6], tip, [x + side * size * 0.8, y + size * 0.3]];
	dab(s, shape, LEAF);
	loop(s, shape, 0.8);
	draw(s, [[x, y], [x + side * size * 1.2, y - size * 0.3]], 0.4);
}

// The four plants as they have come up, 76 x 120 per frame, standing on y 120; each still has its two seed leaves.
function plants(): string {
	const s = sheet(8501);
	let marks = '';
	SEEDS.forEach((seed, k) => {
		const x0 = k * 76;
		const cx = x0 + 38;
		marks += part(s, () => {
			if (seed === 'Tomato') {
				draw(s, [[cx + 6, 120], [cx + 6, 22]], 1.4);
				draw(s, [[cx, 118], [cx - 1, 90], [cx + 2, 60], [cx, 34]], 1.6);
				for (const y of [96, 70, 46]) draw(s, [[cx, y], [cx + 6, y - 1], [cx + 4, y + 2]], 0.6);
				for (const [y, side] of [[104, -1], [86, 1], [74, -1], [58, 1], [44, -1]] as P[]) leaf(s, cx, y, side, 9, true);
				for (const [x, y] of [[cx - 12, 86], [cx - 5, 92], [cx + 14, 64], [cx + 20, 70], [cx - 12, 50]] as P[]) tomato(s, x, y, 4.6);
			}
			if (seed === 'Sunflower') {
				draw(s, [[cx, 120], [cx + 1, 70], [cx, 30]], 2.2);
				for (const [y, side] of [[100, -1], [88, 1], [72, -1], [58, 1]] as P[]) leaf(s, cx, y, side, 11);
				sunflower(s, cx, 20, 17);
			}
			if (seed === 'Sweet pea') {
				for (const dx of [-16, 16]) draw(s, [[cx + dx, 120], [cx, 14]], 1.2);
				draw(s, [[cx - 4, 18], [cx + 4, 18]], 1);
				draw(s, [[cx - 2, 118], [cx - 10, 96], [cx + 6, 74], [cx - 6, 52], [cx + 4, 32]], 1.1);
				for (const [x, y] of [[cx - 10, 96], [cx + 6, 74], [cx - 6, 52]] as P[]) draw(s, arc(x + 3, y - 3, 3, 3, 90, 400, 10), 0.6);
				for (const [y, side] of [[104, 1], [84, -1], [64, 1], [44, -1]] as P[]) leaf(s, cx + side * 2, y, side, 6);
				for (const [x, y] of [[cx + 12, 90], [cx - 14, 70], [cx + 12, 54], [cx - 9, 36], [cx + 6, 28]] as P[]) pea(s, x, y, 5);
			}
			if (seed === 'Chilli') {
				draw(s, [[cx, 120], [cx, 76]], 1.6);
				for (const side of [-1, 1]) draw(s, [[cx, 82], [cx + side * 14, 60], [cx + side * 18, 46]], 1.2);
				draw(s, [[cx, 78], [cx + 2, 44]], 1.2);
				for (const [x, y, side] of [[cx, 100, -1], [cx, 92, 1], [cx - 10, 66, -1], [cx + 10, 66, 1], [cx - 16, 50, -1], [cx + 16, 50, 1], [cx + 2, 48, 1], [cx + 2, 52, -1]] as [number, number, number][]) leaf(s, x, y, side, 7);
				for (const [x, y] of [[cx - 8, 78], [cx + 9, 76], [cx - 18, 62], [cx + 20, 60], [cx, 60]] as P[]) chilli(s, x, y, 5);
			}
			seedLeaves(s, cx, 120);
		});
	});
	return finish(s, '0 0 304 122', [], marks);
}

// Seeds just sown, 48 x 18: a little ridge of fresh dark soil along a drill, and the seeds lying in it.
function sown(): string {
	const s = sheet(8701);
	let marks = '';
	marks += part(s, () => {
		const ridge: P[] = [...arc(24, 15, 22, 7, 180, 360, 16), [46, 16], [2, 16]];
		dab(s, ridge, '#5e4430');
		draw(s, arc(24, 15, 22, 7, 185, 355, 16), 1.1);
		draw(s, [[6, 12], [42, 12.3]], 0.9);
		for (const x of [10, 17, 24, 31, 38]) {
			const seed = ellipse(x, 11, 2.2, 1.5, 10);
			dab(s, seed, '#efe4c8');
			loop(s, seed, 0.7);
		}
	});
	return finish(s, '0 0 48 18', [], marks);
}

// The plant label: a flat wooden marker on its stake, 56 x 38, for the pencil name over its head.
function label(): string {
	const s = sheet(8801);
	let marks = '';
	marks += part(s, () => {
		const stake: P[] = [[25, 18], [31, 18], [30, 36], [28, 38], [26, 36]];
		dab(s, stake, STRAW);
		loop(s, stake, 1);
		const head = roundRect(1, 1, 55, 19, 3);
		dab(s, head, STRAW);
		loop(s, head, 1.3);
		draw(s, [[5, 16], [20, 16.4]], 0.3);
	});
	return finish(s, '0 0 56 40', [], marks);
}

// The neighbour leaning on the fence, 60 x 58 per frame, her forearms on the board tops at y 52: 0 looking over, 1 delighted.
function neighbour(): string {
	const s = sheet(8901);
	let marks = '';
	for (const k of [0, 1]) {
		const x = (dx: number) => k * 60 + dx;
		const cx = x(30);
		marks += part(s, () => {
			const body: P[] = [[x(12), 54], [x(15), 36], [x(45), 36], [x(48), 54]];
			dab(s, body, '#b9a3d6');
			loop(s, body, 1.3);
			draw(s, [[cx - 6, 36], [cx, 43], [cx + 6, 36]], 0.8);
		});
		// Grey locs hanging behind her face to the shoulders.
		marks += part(s, () => {
			for (const dx of [-11.5, -9.5, 9.5, 11.5]) {
				const loc = roundRect(cx + dx - 1.2, 16, cx + dx + 1.2, 38 - Math.abs(dx) * 0.3, 1.1);
				dab(s, loc, GREY_LOCS);
				loop(s, loc, 0.45);
			}
		});
		marks += part(s, () => {
			const neck = box(cx - 3, 32.5, cx + 3, 37);
			dab(s, neck, DEEP_SKIN);
			draw(s, [[cx - 3, 32.5], [cx - 3, 37]], 0.8);
			draw(s, [[cx + 3, 32.5], [cx + 3, 37]], 0.8);
			const head = ellipse(cx, 24, 8.5, 10, 28);
			dab(s, head, DEEP_SKIN);
			draw(s, [...arc(cx, 24, 8.5, 10, 0, 360, 28)], 0.9);
			for (const side of [-1, 1]) {
				const hoop = ellipse(cx + side * 8.8, 28.6, 1.3, 1.6, 10);
				dab(s, hoop, YELLOW);
				loop(s, hoop, 0.5);
			}
			const fringe: P[] = [[cx - 8.2, 21], [cx - 6, 16], [cx + 6, 16], [cx + 8.2, 21], [cx + 4, 18.5], [cx - 4, 18.5]];
			dab(s, fringe, GREY_LOCS);
			for (const side of [-1, 1]) {
				if (k) draw(s, arc(cx + side * 3.6, 24, 1.8, 1.4, 200, 340, 6), 1);
				else dot(s, cx + side * 3.6, 23.6, 1);
				draw(s, [[cx + side * 5.4, 20.6 - k * 0.8], [cx + side * 2, 21 - k * 0.8]], 0.8);
			}
			draw(s, [[cx - 0.4, 24.5], [cx - 1.2, 27.4], [cx + 0.6, 27.6]], 0.8);
			if (k) {
				const mouth = arc(cx, 29.4, 2.8, 2.4, 0, 180, 10);
				dab(s, mouth, '#7a3a34');
				loop(s, mouth, 0.8);
			} else draw(s, arc(cx, 29.2, 2.8, 1.4, 15, 165, 8), 0.9);
		});
		// The sun hat over all of it: a dome crown with a green band, and a wide straw brim.
		marks += part(s, () => {
			const crown: P[] = [[cx - 8, 15], ...arc(cx, 15, 8, 9, 180, 360, 12), [cx + 8, 15]];
			dab(s, crown, STRAW);
			loop(s, crown, 1.1);
			draw(s, [[cx - 8, 12.5], [cx + 8, 12.5]], 0.6);
			const band = box(cx - 8, 12.5, cx + 8, 15);
			dab(s, band, GREEN);
			const brim = ellipse(cx, 16, 18, 3.4, 26);
			dab(s, brim, STRAW);
			loop(s, brim, 1.1);
			draw(s, arc(cx, 16, 13, 1.8, 20, 160, 10), 0.4);
		});
		// Her forearms folded on the board tops, hands over the edge.
		marks += part(s, () => {
			const arms = roundRect(x(8), 47, x(52), 55, 3.5);
			dab(s, arms, '#b9a3d6');
			loop(s, arms, 1.2);
			draw(s, [[cx, 47.5], [cx + 1, 54.5]], 0.6);
			for (const side of [-1, 1]) {
				const hand = ellipse(cx + side * 9, 56, 3.4, 3, 12);
				dab(s, hand, DEEP_SKIN);
				loop(s, hand, 0.9);
			}
		});
	}
	return finish(s, '0 0 120 60', [], marks);
}

write('sg-raised-bed-garden', garden());
write('sg-raised-bed-packets', packets());
write('sg-raised-bed-plants', plants());
write('sg-raised-bed-sown', sown());
write('sg-raised-bed-label', label());
write('sg-raised-bed-gardener', neighbour());
