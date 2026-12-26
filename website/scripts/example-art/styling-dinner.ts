// Dinner for two, for the Styling "send a number to your CSS" sample: a little restaurant in the evening, two nervous diners at a table with a candle, the candle's flame, its glow, both pairs of eyes, and the dimmer on the wall with its knob.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 180. The floor meets the wall at y 150. The table is centred on x 100 with its top at y 112; the candle's flame burns at (100, 81). She sits at x 36, he at x 164, heads at y 62. The dimmer plate is x 194 to 234, y 44 to 136.
const FLOOR = 150;
const HEAD_Y = 62;
const FLAME: P = [100, 81];
const WINE = '#c25a6e';
const WAX = '#fbf6ea';

// Things the wallpaper and the floor line must not cross.
const busy: [number, number, number, number][] = [
	[4, 6, 56, 46],
	[72, 0, 128, 38],
	[6, 40, 66, 160],
	[134, 40, 194, 160],
	[52, 64, 148, 160],
	[188, 36, 238, 142],
];
const free = (x: number, y: number, pad = 0) => !busy.some(([x0, y0, x1, y1]) => x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad);

// A level line split around everything standing on it.
function across(s: Sheet, y: number, w: number, gaps: [number, number][]) {
	let from = 2;
	for (const [a, b] of [...gaps, [238, 240] as [number, number]].sort((p, q) => p[0] - q[0])) {
		if (a > from + 2) draw(s, [[from, y], [a, y + 0.3]], w);
		from = Math.max(from, b);
	}
}

// One diner on a chair at the table's end; `toward` is +1 when the table is to the right.
function diner(s: Sheet, cx: number, toward: 1 | -1, look: 'her' | 'him'): string {
	const out = -toward;
	const body: P[] = [[cx - 5, 79], [cx - 16, 86], [cx - 18, 122], [cx + 18, 122], [cx + 16, 86], [cx + 5, 79]];
	const lap: P[] = [[cx - 18, 121], [cx + 18, 121], [cx + 17, 131], [cx - 17, 131]];
	const near: P[] = [[cx + 15 * toward, 87], [cx + 23 * toward, 104], [cx + 30 * toward, 110]];
	const far: P[] = [[cx + 16 * out, 88], [cx + 20 * out, 108], [cx + 11 * out, 121]];

	// The chair: its back post on the outside, the seat edge and the front leg.
	const post = cx + 24 * out;
	draw(s, [[post, 58], [post + 0.5, 156]], 1.5);
	loop(s, ellipse(post, 56, 2.2, 2.2, 10), 1.1);
	draw(s, [[post, 131], [cx + 18 * out, 131]], 1.3);
	draw(s, [[post + 2 * toward, 70], [cx + 18 * out, 70]], 0.9);
	draw(s, [[cx + 15 * toward, 131], [cx + 16 * toward, 156]], 1.3);

	const cloth = look === 'her' ? PINK : BLUE;
	dab(s, body, cloth);
	dab(s, lap, look === 'her' ? PINK : '#9a9286');
	let marks = onAccent(s, () => {
		loop(s, body, 1.6);
		draw(s, [[cx - 17, 131], [cx + 17, 131]], 1.3);
		draw(s, near, 1.4);
		draw(s, [near[0]!, [cx + 14 * toward, 98], [cx + 25 * toward, 112], [cx + 30 * toward, 113]], 1.2);
		draw(s, far, 1.4);
		draw(s, [[cx + 13 * out, 96], [cx + 13 * out, 116], [cx + 6 * out, 121]], 1.1);
		if (look === 'her') {
			draw(s, arc(cx, 80, 6, 4, 10, 170, 8), 1);
			for (const x of [-8, 0, 8]) dot(s, cx + x, 104, 1.1);
		} else {
			draw(s, [[cx, 80], [cx + 0.4, 120]], 0.9);
			for (const y of [92, 102, 112]) dot(s, cx + 1.6, y, 0.8);
		}
	});
	if (look === 'him') {
		const tie: P[] = [[cx - 5, 79], [cx, 83], [cx + 5, 79], [cx + 5, 86], [cx, 83], [cx - 5, 86]];
		dab(s, tie, RED);
		marks += onAccent(s, () => loop(s, tie, 1));
	}

	// Shins, shoes, hands; the hand on the table rests on its edge.
	for (const x of [cx - 8, cx + 8]) {
		draw(s, [[x - 4, 131], [x - 4, 154]], 1.2);
		draw(s, [[x + 4, 131], [x + 4, 154]], 1.2);
		loop(s, ellipse(x + 2 * toward, 156, 6, 2.4, 12), 1.3);
	}
	const hands = [ellipse(cx + 31 * toward, 111.5, 3.6, 2.6, 10), ellipse(cx + 11 * out, 122, 3.4, 2.6, 10)];
	const face = ellipse(cx, HEAD_Y, 13, 15, 32);
	const neck: P[] = [[cx - 4, 73], [cx + 4, 73], [cx + 4, 80], [cx - 4, 80]];
	const skin = look === 'her' ? '#f3cfae' : '#d9a67f';
	for (const part of [...hands, face, neck]) dab(s, part, skin);
	const hair: P[] =
		look === 'her'
			? [...arc(cx, HEAD_Y - 1, 17, 18, 180, 360, 18), [cx + 17, HEAD_Y + 14], [cx + 12, HEAD_Y + 15], [cx + 12, HEAD_Y - 4], [cx + 4, HEAD_Y - 10], [cx - 6, HEAD_Y - 8], [cx - 12, HEAD_Y - 3], [cx - 12, HEAD_Y + 15], [cx - 17, HEAD_Y + 14]]
			: [...arc(cx, HEAD_Y - 2, 14.5, 15, 190, 350, 14), [cx + 13, HEAD_Y - 8], [cx + 4, HEAD_Y - 11], [cx - 5, HEAD_Y - 9], [cx - 13, HEAD_Y - 6]];
	dab(s, hair, look === 'her' ? '#c98f5a' : '#9c8064');
	const drop: P[] = [[cx + 15 * out, HEAD_Y - 12], [cx + 13 * out, HEAD_Y - 7], [cx + 15 * out, HEAD_Y - 5], [cx + 17 * out, HEAD_Y - 7]];
	if (look === 'him') dab(s, drop, BLUE);

	// The head: neck, face, ears, nose and a nervous mouth; the eyes are their own drawing.
	marks += onAccent(s, () => {
		for (const hand of hands) loop(s, hand, 1.1);
		draw(s, [[cx - 4, 74], [cx - 4, 80]], 1.2);
		draw(s, [[cx + 4, 74], [cx + 4, 80]], 1.2);
		loop(s, face, 1.6);
		for (const side of [-1, 1]) draw(s, arc(cx + side * 13, HEAD_Y + 1, 3, 4.5, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 8), 1.1);
		draw(s, [[cx + toward, HEAD_Y + 1], [cx + 2.5 * toward, HEAD_Y + 6], [cx, HEAD_Y + 6.5]], 1);
		for (const side of [-1, 1]) draw(s, arc(cx + side * 5, HEAD_Y - 6.5, 3.2, 1.6, 200, 340, 6), 1);
		if (look === 'her') draw(s, arc(cx, HEAD_Y + 8, 3.5, 2.2, 20, 160, 6), 1.1);
		else draw(s, [[cx - 4, HEAD_Y + 9], [cx - 2, HEAD_Y + 8], [cx, HEAD_Y + 9], [cx + 2, HEAD_Y + 8], [cx + 4, HEAD_Y + 9]], 1);
		loop(s, hair, 1.5);
		shade(s, hair, look === 'her' ? 1.2 : 0.5, 2.2);
		if (look === 'him') loop(s, drop, 0.9);
	});
	return marks;
}

function room(): string {
	const s = sheet(4101);
	let marks = '';

	// The room's edge, the floor line and the boards.
	loop(s, box(1.5, 1.5, 238.5, 178.5), 1.8);
	across(s, FLOOR, 1.5, [[11, 17], [33, 45], [49, 55], [61, 67], [133, 139], [145, 151], [153, 167], [183, 189]]);
	for (const [y, gaps] of [[163, [[22, 50], [150, 178]]], [174, []]] as const) across(s, y, 0.6, [...gaps]);
	for (const x of [30, 96, 150, 214]) draw(s, [[x, FLOOR + 1], [x - 3, 162]], 0.5);

	// Wallpaper: a small diamond in a grid, left out wherever something stands.
	for (let y = 12; y < FLOOR - 6; y += 20)
		for (let x = 12 + ((y / 20) % 2) * 10; x < 238; x += 20) {
			if (!free(x, y, 3)) continue;
			draw(s, [[x, y - 2.5], [x + 2, y], [x, y + 2.5], [x - 2, y], [x, y - 2.5]], 0.6);
		}

	// A painting of a little boat.
	loop(s, roundRect(10, 10, 50, 40, 1.5), 1.5);
	loop(s, roundRect(14, 14, 46, 36, 1), 0.8);
	const sea: P[] = [[15, 28], [22, 26.5], [30, 28.5], [38, 26.5], [45, 28], [45, 35], [15, 35]];
	dab(s, sea, BLUE);
	marks += onAccent(s, () => {
		draw(s, sea.slice(0, 5), 0.9);
		draw(s, [[24, 26.5], [36, 26.5], [34, 29], [26, 29], [24, 26.5]], 0.9);
		draw(s, [[30, 26], [30, 17]], 0.8);
		draw(s, [[30.5, 17.5], [36, 25], [30.5, 25]], 0.8);
	});

	// The lamp over the table: cord, shade and bulb.
	draw(s, [[100, 2], [100.3, 16]], 1);
	const shadeTop: P[] = [[91, 16], [109, 16], [118, 30], [82, 30]];
	dab(s, shadeTop, YELLOW);
	marks += onAccent(s, () => {
		loop(s, shadeTop, 1.5);
		draw(s, [[86, 26], [114, 26]], 0.7);
	});
	draw(s, arc(100, 30, 5, 4, 0, 180, 8), 1.1);

	marks += diner(s, 36, 1, 'her');
	marks += diner(s, 164, -1, 'him');

	// The table: cloth, the top's edge, the legs below the cloth.
	const hem: P[] = Array.from({ length: 22 }, (_, i): P => [57 + i * (86 / 21), 146 + (i % 2 ? 2.2 : 0)]);
	loop(s, [...arc(100, 112, 40, 5, 0, 180, 16), [57, 146], ...hem.slice(1, -1), [143, 146]], 1.5);
	draw(s, [...arc(100, 112, 40, 5, 180, 236, 6)], 1.1);
	draw(s, [...arc(100, 112, 40, 5, 256, 284, 4)], 1.1);
	draw(s, [...arc(100, 112, 40, 5, 304, 360, 6)], 1.1);
	shade(s, [[124, 116], [140, 113], [143, 146], [128, 146]], -0.9, 2.6);
	for (const x of [64, 136]) draw(s, [[x, 148], [x, 156]], 1.4);
	for (const x of [76, 100, 124]) draw(s, [[x, 119], [x + (x - 100) * 0.04, 145]], 0.5);

	// Two plates at the front, two glasses of red, and the candle in its saucer.
	for (const x of [82, 118]) {
		loop(s, ellipse(x, 116, 9, 2.2, 16), 1.1);
		draw(s, arc(x, 116, 5.5, 1.2, 10, 170, 6), 0.6);
	}
	for (const x of [72, 128]) {
		const bowl: P[] = [[x - 5, 92], [x + 5, 92], ...arc(x, 96, 5, 6, 0, 180, 8)];
		const wine: P[] = [[x - 4.7, 98], [x + 4.7, 98], ...arc(x, 96, 4.6, 5.6, 20, 160, 6)];
		dab(s, wine, WINE);
		marks += onAccent(s, () => loop(s, bowl, 1.1));
		draw(s, [[x, 102], [x, 110]], 1.1);
		draw(s, arc(x, 110.5, 4, 1.3, 180, 360, 6), 1);
		draw(s, [[x - 4, 110.5], [x + 4, 110.5]], 1);
	}
	const candle = roundRect(97, 90, 103, 110, 1);
	dab(s, candle, WAX);
	marks += onAccent(s, () => {
		loop(s, candle, 1.2);
		draw(s, [[99, 92], [99.3, 96], [98.6, 97]], 0.7);
	});
	draw(s, [[100, 90], [100.3, 86.5]], 0.9);
	loop(s, ellipse(100, 110.5, 8, 2.2, 14), 1.2);

	return finish(s, '0 0 240 180', [box(0, 0, 240, 180)], marks);
}

// The flame alone: it stays bright however dark the room gets.
function candle(): string {
	const s = sheet(4201);
	const [x, y] = FLAME;
	const outer: P[] = [[x, y - 9], [x + 3.4, y - 1], [x + 3.2, y + 3], [x, y + 5.5], [x - 3.2, y + 3], [x - 3.4, y - 1]];
	const inner: P[] = [[x, y - 2], [x + 1.6, y + 2], [x, y + 4], [x - 1.6, y + 2]];
	dab(s, outer, YELLOW);
	dab(s, inner, '#f29a5a');
	const marks = onAccent(s, () => loop(s, outer, 1));
	return finish(s, '0 0 240 180', [], marks);
}

// The candle's glow: rings of warm light round the flame and a pool of it on the cloth.
function glow(): string {
	const [x, y] = FLAME;
	const ring = (rx: number, ry: number, cy: number, o: number, seed: number) => `<path fill="${YELLOW}" opacity="${o}" d="${wash(ellipse(x, cy, rx, ry, 28), seed, 0, 2)}"/>`;
	const s = sheet(4301);
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2 + 0.2;
		const [c, n] = [Math.cos(a), Math.sin(a)];
		draw(s, [[x + c * 15, y + n * 15], [x + c * 21, y + n * 21]], 0.9);
	}
	const rays = `<path fill="${YELLOW}" d="${s.ink}"/>`;
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">' +
		ring(70, 60, y + 8, 0.08, 1) + ring(56, 48, y + 6, 0.1, 5) + ring(42, 36, y + 4, 0.13, 2) + ring(30, 27, y + 3, 0.18, 6) + ring(19, 18, y + 2, 0.26, 3) + ring(36, 5, 112, 0.35, 4) + rays + '</svg>'
	);
}

// Both pairs of eyes, white with dark pupils, each pair looking at the other diner.
function eyes(): string {
	const s = sheet(4401);
	const marks = onAccent(s, () => {
		for (const [cx, toward] of [[36, 1], [164, -1]] as const)
			for (const side of [-1, 1]) {
				const x = cx + side * 5;
				loop(s, ellipse(x, HEAD_Y - 1, 3.1, 3.6, 14), 0.9);
				dot(s, x + toward * 1.3, HEAD_Y - 0.6, 1.4);
			}
	});
	const whites = [36, 164].flatMap((cx) => [-1, 1].map((side) => ellipse(cx + side * 5, HEAD_Y - 1, 3.1, 3.6, 14)));
	const fill = `<path fill="${WAX}" d="${whites.map((p) => pathOf(p, true)).join('')}"/>`;
	return finish(s, '0 0 240 180', [], fill + marks);
}

// The dimmer's wall plate: screws, the slot the knob runs in, and marks from low to high.
function plate(): string {
	const s = sheet(4501);
	const face = roundRect(194, 44, 234, 136, 3.5);
	loop(s, face, 1.6);
	shade(s, [[229, 48], [234, 48], [234, 136], [229, 136]], -0.9, 1.6);
	for (const y of [50, 130]) {
		loop(s, ellipse(214, y, 2.2, 2.2, 10), 0.9);
		draw(s, [[212.7, y + 1.1], [215.3, y - 1.1]], 0.6);
	}
	const slot = roundRect(212, 58, 216, 122, 2);
	loop(s, slot, 1.1);
	shade(s, slot, -0.9, 1.1);
	for (let y = 60; y <= 120; y += 5) draw(s, [[200, y], [200 + (128 - y) / 14, y]], 0.6);
	return finish(s, '0 0 240 180', [face]);
}

// The knob, 34 x 14, with ridges to grip.
function knob(): string {
	const s = sheet(4601);
	const body = roundRect(1.5, 1.5, 32.5, 12.5, 3);
	loop(s, body, 1.6);
	for (const x of [12, 17, 22]) draw(s, [[x, 4], [x, 10]], 1);
	shade(s, [[2, 9.5], [32, 9.5], [32, 12], [2, 12]], -0.9, 1.2);
	return finish(s, '0 0 34 14', [body]);
}

write('st-dinner-room', room());
write('st-dinner-candle', candle());
write('st-dinner-glow', glow());
write('st-dinner-eyes', eyes());
write('st-dinner-plate', plate());
write('st-dinner-knob', knob());
