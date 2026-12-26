// Blush, for the Styling "send a number to your CSS" sample: a shy boy at a house party, the cheeks his blush fills, the little lines on them, your hand with the cold drink, and the speech bubbles you talk to him with.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 200 with the floor at y 172. His face is centred on (120, 80); his cheeks sit on y 95, 18 either side. The glass stands in your hand at x 190 to 234, y 124 to 188.
const FLOOR = 172;
const FACE: P = [120, 80];
const CHEEK_X = 18;
// The cheeks' colour at no blush: the face is filled with exactly this, so a cheek at 0 cannot be seen.
const SKIN = '#ffdab9';
const JUMPER = GREEN;

// Bunting from wall to wall, sagging in the middle.
const sag = (x: number) => 9 + Math.sin((x / 240) * Math.PI) * 18;

function bunting(s: Sheet): string {
	let marks = '';
	draw(s, Array.from({ length: 25 }, (_, i): P => [i * 10, sag(i * 10)]), 1.1);
	const colours = [PINK, YELLOW, BLUE, GREEN];
	for (let i = 0; i < 11; i++) {
		const x = 8 + i * 21.5;
		const flag: P[] = [[x, sag(x)], [x + 13, sag(x + 13)], [x + 6.5, sag(x + 6.5) + 14]];
		dab(s, flag, colours[i % 4] ?? PINK);
		marks += onAccent(s, () => loop(s, flag, 1));
	}
	return marks;
}

// The snack table on the left: a bowl of punch, cups and a plate of crisps.
function table(s: Sheet): string {
	let marks = '';
	draw(s, [[4, 132], [64, 132]], 1.5);
	draw(s, [[4, 136], [64, 136]], 1);
	for (const x of [10, 58]) draw(s, [[x, 136], [x, FLOOR + 2]], 1.4);
	const punch: P[] = [...arc(30, 120, 16, 11, 0, 180, 12)];
	dab(s, punch, PINK);
	marks += onAccent(s, () => {
		loop(s, punch, 1.3);
		draw(s, [[18, 125], [42, 125]], 0.6);
	});
	draw(s, [[14, 120], [46, 120]], 1.2);
	draw(s, [[24, 112], [28, 120]], 1);
	draw(s, arc(22, 110, 3, 3, 180, 360, 6), 1);
	for (const x of [50, 58]) {
		const cup: P[] = [[x - 3, 122], [x + 3, 122], [x + 2.2, 131], [x - 2.2, 131]];
		dab(s, cup, BLUE);
		marks += onAccent(s, () => loop(s, cup, 1));
	}
	loop(s, ellipse(52, 108, 9, 2, 12), 1);
	for (const [x, y] of [[48, 106], [52, 105], [56, 106]] as P[]) draw(s, arc(x, y, 2.4, 1.4, 180, 360, 5), 0.8);
	return marks;
}

// Two balloons on the right, tied to a chair back.
function balloons(s: Sheet): string {
	let marks = '';
	for (const [x, y, c] of [[204, 56, PINK], [224, 68, YELLOW]] as const) {
		const body = ellipse(x, y, 11, 13, 24);
		dab(s, body, c);
		marks += onAccent(s, () => {
			loop(s, body, 1.3);
			draw(s, arc(x - 4, y - 5, 4, 5, 200, 260, 4), 0.8);
		});
		draw(s, [[x - 1.5, y + 13], [x + 1.5, y + 13], [x, y + 15], [x - 1.5, y + 13]], 0.9);
		draw(s, Array.from({ length: 8 }, (_, i): P => [x + Math.sin(i * 1.2) * 2 + (214 - x) * (i / 7), y + 15 + i * ((128 - y - 15) / 7)]), 0.7);
	}
	draw(s, [[206, 128], [222, 128]], 1.4);
	draw(s, [[208, 128], [208, 140]], 1.2);
	draw(s, [[220, 128], [220, 140]], 1.2);
	return marks;
}

// Him, front-on, shoulders up round his ears, hands clasped, looking at the floor.
function boy(s: Sheet): string {
	const [cx, cy] = FACE;
	const head = ellipse(cx, cy, 29, 31, 40);
	const neck: P[] = [[cx - 8, 106], [cx + 8, 106], [cx + 8, 120], [cx - 8, 120]];
	const body: P[] = [[cx - 12, 116], [cx - 40, 126], [cx - 48, 150], [cx - 46, 200], [cx + 46, 200], [cx + 48, 150], [cx + 40, 126], [cx + 12, 116]];
	const hands = [ellipse(cx - 6, 176, 8, 6, 14), ellipse(cx + 6, 178, 8, 6, 14)];
	const ears = [-1, 1].map((side) => ellipse(cx + side * 29, cy + 4, 5, 8, 14));

	dab(s, body, JUMPER);
	let marks = onAccent(s, () => {
		loop(s, body, 1.7);
		// The knit: a band of zigzag across the chest, ribbing at the neck.
		draw(s, Array.from({ length: 13 }, (_, i): P => [cx - 36 + i * 6, 146 + (i % 2) * 5]), 0.9);
		draw(s, Array.from({ length: 13 }, (_, i): P => [cx - 36 + i * 6, 154 + (i % 2) * 5]), 0.9);
		draw(s, arc(cx, 117, 15, 6, 10, 170, 10), 1.2);
		// Arms down the sides and in to the hands.
		for (const side of [-1, 1]) {
			draw(s, [[cx + side * 38, 132], [cx + side * 36, 160], [cx + side * 16, 178]], 1.3);
			draw(s, [[cx + side * 30, 150], [cx + side * 28, 166], [cx + side * 16, 172]], 1);
		}
	});

	// Skin is one flat fill, not a wash, so the cheeks match it exactly.
	const skin = [...ears, neck, head, ...hands];
	marks += `<path fill="${SKIN}" d="${skin.map((p) => pathOf(p, true)).join('')}"/>`;
	marks += onAccent(s, () => {
		for (const ear of ears) loop(s, ear, 1.3);
		draw(s, [[cx - 8, 106], [cx - 8, 118]], 1.3);
		draw(s, [[cx + 8, 106], [cx + 8, 118]], 1.3);
		loop(s, head, 1.8);
		for (const hand of hands) loop(s, hand, 1.2);
		draw(s, [[cx - 2, 172], [cx + 1, 182]], 0.8);

		// Eyes down and to the side, brows up in the middle.
		for (const side of [-1, 1]) {
			const x = cx + side * 11;
			draw(s, arc(x, cy - 1, 5, 3, 200, 340, 8), 1.2);
			dot(s, x - 2, cy + 1.5, 1.9);
			draw(s, [[x - side * 6, cy - 11], [x + side * 1, cy - 14], [x + side * 6, cy - 13]], 1.2);
		}
		draw(s, [[cx, cy + 3], [cx - 2, cy + 9], [cx + 1, cy + 9.5]], 1.1);
		draw(s, [[cx - 5, cy + 18], [cx - 2.5, cy + 16.5], [cx, cy + 18], [cx + 2.5, cy + 16.5], [cx + 5, cy + 18]], 1.1);

		// Curly hair, a mop of loops over the top of his head.
		for (let i = 0; i < 11; i++) {
			const a = 196 + i * 14.8;
			const r = (a * Math.PI) / 180;
			const x = cx + Math.cos(r) * 27;
			const y = cy - 4 + Math.sin(r) * 29;
			loop(s, ellipse(x, y, 6.5, 5.5, 12), 1.2);
		}
		for (const [x, y] of [[cx - 14, cy - 26], [cx, cy - 30], [cx + 14, cy - 26], [cx - 6, cy - 21], [cx + 8, cy - 21]] as P[]) loop(s, ellipse(x, y, 5.5, 4.5, 12), 1.1);
	});
	return marks;
}

function party(): string {
	const s = sheet(5101);
	let marks = '';
	loop(s, box(1.5, 1.5, 238.5, 198.5), 1.8);
	draw(s, [[2, FLOOR], [68, FLOOR]], 1.5);
	draw(s, [[172, FLOOR], [238, FLOOR + 0.4]], 1.5);
	draw(s, [[24, FLOOR + 1], [18, 196]], 0.5);
	// Confetti on the floor.
	for (const [x, y, a] of [[20, 184, 0.3], [44, 190, -0.6], [166, 182, 0.8], [176, 192, -0.2], [60, 180, 1.1]] as const)
		draw(s, [[x, y], [x + Math.cos(a) * 4, y + Math.sin(a) * 4]], 1.2);
	marks += bunting(s);
	marks += table(s);
	marks += balloons(s);
	// The window behind him is night.
	loop(s, roundRect(168, 92, 192, 120, 1.5), 1.2);
	shade(s, roundRect(170, 94, 190, 118, 1), -0.9, 1.6);
	marks += boy(s);
	marks += hand(s);
	return finish(s, '0 0 240 200', [box(0, 0, 240, 200)], marks);
}

// The cheeks' shape, used as a mask: two soft blobs in a 52 x 14 box over (94, 88) to (146, 102).
function cheeks(): string {
	const blobs = [-1, 1].map((side) => wash(ellipse(26 + side * CHEEK_X, 7, 7.5, 4.6, 20), 5200 + side, 0, 1.2));
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 14"><path d="${blobs.join('')}"/></svg>`;
}

// Little blush strokes on each cheek, in the same 52 x 14 box.
function blushLines(): string {
	const s = sheet(5301);
	const marks = onAccent(s, () => {
		for (const side of [-1, 1])
			for (const dx of [-3.5, 0, 3.5]) {
				const x = 26 + side * CHEEK_X + dx;
				draw(s, [[x + 1.4, 4.2], [x - 1.4, 9.8]], 0.9);
			}
	});
	return finish(s, '0 0 52 14', [], marks);
}

// Your hand, coming in from the bottom right corner, the glass standing on your palm.
function hand(s: Sheet): string {
	const sleeve: P[] = [[214, 200], [222, 192], [240, 190], [240, 200]];
	const palm: P[] = [[188, 189], [192, 185], [232, 185], [238, 191], [230, 197], [196, 197]];
	const thumb: P[] = [[230, 186], [233, 172], [237, 170], [239, 175], [237, 190]];
	dab(s, sleeve, BLUE);
	for (const part of [palm, thumb]) dab(s, part, '#e8b48f');
	return onAccent(s, () => {
		loop(s, sleeve, 1.4);
		loop(s, palm, 1.5);
		loop(s, thumb, 1.3);
		for (const x of [196, 204, 212]) draw(s, arc(x, 190, 3.6, 3, 180, 300, 5), 0.8);
		draw(s, [[202, 194], [222, 194]], 0.6);
	});
}

// The cold drink, 44 x 64: a tall glass of lemonade with ice, a lemon slice and a straw.
function glass(): string {
	const s = sheet(5501);
	const cup: P[] = [[6, 8], [38, 8], [35, 60], [9, 60]];
	const drink: P[] = [[7.2, 18], [36.8, 18], [35, 59], [9, 59]];
	const lemon = arc(34, 9, 7, 7, 180, 360, 10);
	dab(s, drink, YELLOW);
	dab(s, lemon, YELLOW);
	const straw: P[] = [[20, 2], [24, 2], [22, 40], [19, 40]];
	dab(s, straw, PINK);
	const marks = onAccent(s, () => {
		loop(s, straw, 0.9);
		for (const [x, y] of [[13, 24], [24, 30], [15, 40]] as P[]) loop(s, roundRect(x, y, x + 8, y + 8, 1.5), 0.9);
		draw(s, [[7.2, 18], [36.8, 18]], 0.8);
		for (const y of [26, 36, 46]) dot(s, 30, y, 0.7);
		loop(s, cup, 1.6);
		loop(s, lemon, 1.1);
		for (const a of [200, 240, 270, 300, 340]) draw(s, [[34, 9], [34 + Math.cos((a * Math.PI) / 180) * 6, 9 + Math.sin((a * Math.PI) / 180) * 6]], 0.6);
		draw(s, [[10, 54], [12, 30]], 0.7);
	});
	return finish(s, '0 0 44 64', [cup], marks);
}

// A speech bubble's body, stretched to fit its words, and its tail, pointing down at you.
function bubble(): string {
	const s = sheet(5601);
	const body = roundRect(2, 2, 198, 38, 11);
	loop(s, body, 1.6);
	return finish(s, '0 0 200 40', [body]).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

function tail(): string {
	const s = sheet(5701);
	const fill: P[] = [[1, 0], [21, 0], [14, 15], [4, 0]];
	draw(s, [[2, 2.4], [14, 15], [17, 2.4]], 1.6);
	return finish(s, '0 0 22 16', [fill]);
}

write('st-blush-party', party());
write('st-blush-cheeks', cheeks());
write('st-blush-lines', blushLines());
write('st-blush-glass', glass());
write('st-blush-bubble', bubble());
write('st-blush-tail', tail());
