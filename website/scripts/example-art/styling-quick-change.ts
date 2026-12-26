// The quick-change booth, for the Styling "the look changes when the state does" sample: a backstage booth with a curtain, one actor in four costumes (king, cow, tree, ghost), and his shadow on the curtain while he changes.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 236 with the floor at y 220. The booth's opening runs x 42 to 198 under a rail at y 18; the actor's 100 x 170 frame stands at x 70, y 50; the curtain hangs from x 42, y 18, 156 x 198 when shut.
const FLOOR = 220;
const SKIN = '#f2c6a4';
const WHITE = '#fbf6ea';
const WOOD = '#e6c48f';
const BARK = '#c9a27a';
const CURTAIN = '#d9675c';
const DARK = '#2d2a24';

// Runs `marks` and lifts its washes (made solid) and ink out of the sheet, so they sit over everything drawn before.
function above(s: Sheet, marks: () => void): string {
	const wash = s.wash.length;
	const ink = onAccent(s, marks);
	const fills = s.wash.slice(wash).replaceAll('opacity=".85"', '');
	s.wash = s.wash.slice(0, wash);
	return fills + ink;
}

// A filled blot of dark ink, for cow spots and hooves.
const blot = (s: Sheet, pts: P[]) => void (s.ink += pathOf(pts, true));

function booth(): string {
	const s = sheet(8101);
	let marks = '';

	// The floor and its boards.
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.8);
	for (const y of [226, 232]) draw(s, [[0, y], [240, y + 0.3]], 0.5);
	for (const [x, y] of [[30, 220], [96, 226], [150, 220], [210, 226], [60, 232], [180, 232]] as P[]) draw(s, [[x, y], [x + 0.2, y + 6]], 0.5);

	// The booth's back wall, a hook with an empty hanger, and its shadow.
	const back = box(42, 18, 198, FLOOR);
	shade(s, box(44, 20, 196, FLOOR - 2), -0.9, 9);
	draw(s, [[176, 40], [176, 46], [180, 48]], 1.1);
	draw(s, [[176, 48], [164, 58], [188, 58], [176, 48]], 0.9);

	// The frame: two posts, the board on top with a star, and the curtain rail.
	const posts = [box(34, 12, 42, FLOOR), box(198, 12, 206, FLOOR)];
	const board = roundRect(26, 2, 214, 16, 2);
	for (const post of posts) dab(s, post, WOOD);
	dab(s, board, WOOD);
	const star: P[] = Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 ? 2.6 : 6;
		return [120 + Math.cos(a) * r, 9 + Math.sin(a) * r];
	});
	dab(s, star, YELLOW);
	marks += onAccent(s, () => {
		for (const post of posts) loop(s, post, 1.5);
		loop(s, board, 1.5);
		loop(s, star, 1);
		for (const x of [38, 202]) draw(s, [[x, 30], [x + 0.3, 200]], 0.5);
	});
	draw(s, [[42, 19], [198, 19.3]], 1.3);

	// Left: a hat stand with a feather boa. Right: a mirror ringed with bulbs, and a stool.
	draw(s, [[17, 70], [17.4, 216]], 1.6);
	draw(s, [[6, 220], [17, 210], [28, 220]], 1.4);
	for (const side of [-1, 1]) draw(s, [[17, 78], [17 + side * 9, 72], [17 + side * 10, 76]], 1.1);
	marks += above(s, () => {
		const boa: P[] = [[6, 76], [12, 76], [14, 120], [9, 150], [3, 150], [7, 118]];
		dab(s, boa, PINK);
		draw(s, [[6, 76], [8, 120], [4, 150]], 1);
		draw(s, [[12, 76], [13, 120], [10, 150]], 1);
		for (let y = 84; y < 148; y += 8) draw(s, [[5 + (y - 84) * 0.02, y], [12, y + 3]], 0.6);
	});
	const mirror = ellipse(223, 92, 11, 20, 26);
	marks += above(s, () => {
		dab(s, mirror, '#dfe9ef');
		loop(s, mirror, 1.4);
		draw(s, [[217, 82], [220, 78]], 0.7);
		draw(s, [[217, 90], [224, 80]], 0.7);
	});
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		const bulb = ellipse(223 + Math.cos(a) * 15, 92 + Math.sin(a) * 25, 2.6, 2.6, 8);
		dab(s, bulb, YELLOW);
		marks += onAccent(s, () => loop(s, bulb, 0.8));
	}
	draw(s, [[212, 186], [234, 186]], 1.4);
	for (const x of [214, 232]) draw(s, [[x, 186], [x, FLOOR]], 1.2);

	return finish(s, '0 0 240 236', [back], marks);
}

// The actor's own face, the same under every costume: bushy brows and a curled moustache. Centred on (cx, cy).
function face(s: Sheet, cx: number, cy: number): string {
	return above(s, () => {
		const head = ellipse(cx, cy, 13, 16, 30);
		s.wash += `<path fill="${SKIN}" d="${pathOf(head, true)}"/>`;
		loop(s, head, 1.4);
		for (const side of [-1, 1]) {
			draw(s, [[cx + side * 9, cy - 7], [cx + side * 6, cy - 9], [cx + side * 2, cy - 8]], 1.8);
			dot(s, cx + side * 5, cy - 3, 1.3);
			draw(s, [[cx, cy + 6], [cx + side * 6, cy + 5], [cx + side * 10, cy + 2], [cx + side * 9, cy - 1], [cx + side * 7, cy + 1]], 1.4);
		}
		draw(s, [[cx - 0.5, cy - 2], [cx - 2.5, cy + 3], [cx + 1, cy + 3.5]], 1);
		draw(s, arc(cx, cy + 6, 4.5, 3, 30, 150, 6), 1.1);
	});
}

// Hands, small mitts at the ends of the sleeves.
const hand = (s: Sheet, x: number, y: number) =>
	above(s, () => {
		const mitt = ellipse(x, y, 4.5, 5, 12);
		dab(s, mitt, SKIN);
		loop(s, mitt, 1.1);
	});

const shoes = (s: Sheet, x: number) =>
	above(s, () => {
		for (const side of [-1, 1]) blot(s, ellipse(x + side * 9, 166, 8, 3.5, 12));
	});

function king(s: Sheet, x: number): string {
	let out = above(s, () => {
		const cape: P[] = [[x + 28, 62], [x + 72, 62], [x + 90, 164], [x + 10, 164]];
		dab(s, cape, RED);
		loop(s, cape, 1.5);
		for (const dx of [18, 82]) draw(s, [[x + 50 + (dx - 50) * 0.4, 70], [x + dx, 160]], 0.6);
	});
	out += shoes(s, x + 50);
	out += above(s, () => {
		const tunic: P[] = [[x + 37, 62], [x + 63, 62], [x + 66, 158], [x + 34, 158]];
		dab(s, tunic, BLUE);
		loop(s, tunic, 1.4);
		draw(s, [[x + 35, 112], [x + 65, 112]], 1.2);
		dot(s, x + 50, 112, 1.6);
	});
	out += above(s, () => {
		const collar = roundRect(x + 26, 56, x + 74, 68, 6);
		dab(s, collar, WHITE);
		loop(s, collar, 1.3);
		for (const dx of [32, 42, 52, 62, 70]) blot(s, [[x + dx, 60], [x + dx + 1.2, 63], [x + dx - 1.2, 63]]);
	});
	out += above(s, () => {
		draw(s, [[x + 80, 74], [x + 82, 140]], 2);
		const orb = ellipse(x + 80, 70, 5, 5, 12);
		dab(s, orb, YELLOW);
		loop(s, orb, 1.1);
	});
	out += hand(s, x + 81, 100) + hand(s, x + 24, 104);
	out += face(s, x + 50, 42);
	out += above(s, () => {
		const crown: P[] = [[x + 37, 31], [x + 63, 31], [x + 66, 15], [x + 58, 23], [x + 50, 11], [x + 42, 23], [x + 34, 15]];
		dab(s, crown, YELLOW);
		loop(s, crown, 1.3);
		for (const dx of [42, 50, 58]) dot(s, x + dx, 27, 1.2);
	});
	return out;
}

function cow(s: Sheet, x: number): string {
	let out = above(s, () => {
		for (const side of [-1, 1]) {
			const ear = ellipse(x + 50 + side * 25, 32, 9, 5, 14);
			const inner = ellipse(x + 50 + side * 26, 32, 5, 2.4, 10);
			dab(s, ear, WHITE);
			dab(s, inner, PINK);
			loop(s, ear, 1.2);
			const horn: P[] = [[x + 50 + side * 10, 24], [x + 50 + side * 16, 12], [x + 50 + side * 15, 24]];
			dab(s, horn, '#f3e3b8');
			loop(s, horn, 1.1);
		}
		const hood = ellipse(x + 50, 42, 21, 23, 30);
		dab(s, hood, WHITE);
		loop(s, hood, 1.4);
		blot(s, ellipse(x + 38, 28, 5, 4, 12));
	});
	out += above(s, () => {
		const suit: P[] = [[x + 30, 62], [x + 70, 62], [x + 76, 116], [x + 70, 162], [x + 30, 162], [x + 24, 116]];
		dab(s, suit, WHITE);
		loop(s, suit, 1.5);
		draw(s, [[x + 50, 128], [x + 50.3, 162]], 1);
		for (const [dx, dy, r] of [[36, 80, 6], [62, 94, 7], [40, 140, 6], [64, 146, 5]] as const) blot(s, ellipse(x + dx, dy, r, r * 0.8, 12).map(([px, py], i) => [px + (i % 3) * 0.8, py] as P));
		const udder = ellipse(x + 50, 116, 8, 5, 14);
		dab(s, udder, PINK);
		loop(s, udder, 1.1);
		for (const dx of [-4, 0, 4]) draw(s, [[x + 50 + dx, 120], [x + 50 + dx, 124]], 1);
	});
	out += above(s, () => {
		for (const side of [-1, 1]) {
			const sleeve: P[] = [[x + 50 + side * 18, 66], [x + 50 + side * 30, 100], [x + 50 + side * 24, 104], [x + 50 + side * 14, 80]];
			dab(s, sleeve, WHITE);
			loop(s, sleeve, 1.3);
			blot(s, ellipse(x + 50 + side * 28, 106, 4.5, 4, 12));
			blot(s, ellipse(x + 50 + side * 10, 166, 8, 3.5, 12));
		}
	});
	out += face(s, x + 50, 44);
	return out;
}

function tree(s: Sheet, x: number): string {
	let out = above(s, () => {
		for (const side of [-1, 1]) {
			const branch: P[] = [[x + 50 + side * 12, 70], [x + 50 + side * 32, 36], [x + 50 + side * 36, 40], [x + 50 + side * 20, 76]];
			dab(s, branch, BARK);
			loop(s, branch, 1.3);
			draw(s, [[x + 50 + side * 28, 46], [x + 50 + side * 40, 44]], 1.3);
		}
		const leaves: [number, number, number][] = [[50, 16, 15], [30, 26, 13], [70, 26, 13], [22, 46, 11], [78, 46, 11], [38, 10, 10], [62, 10, 10], [14, 32, 9], [86, 32, 9]];
		for (const [dx, dy, r] of leaves) dab(s, ellipse(x + dx, dy, r, r * 0.85, 16), GREEN);
		for (const [dx, dy, r] of leaves) draw(s, arc(x + dx, dy, r, r * 0.85, 120, 400, 14), 1.1);
		const apple = ellipse(x + 82, 22, 4.5, 4.5, 12);
		dab(s, apple, RED);
		loop(s, apple, 1);
		draw(s, [[x + 82, 17], [x + 83, 14]], 0.9);
	});
	out += above(s, () => {
		const trunk: P[] = [[x + 34, 62], [x + 66, 62], [x + 66, 146], [x + 76, 166], [x + 24, 166], [x + 34, 146]];
		dab(s, trunk, BARK);
		loop(s, trunk, 1.5);
		for (const [dx, y0, y1] of [[42, 72, 100], [56, 84, 122], [46, 116, 150], [60, 134, 158]] as const) draw(s, [[x + dx, y0], [x + dx + 1.5, (y0 + y1) / 2], [x + dx - 0.5, y1]], 0.7);
		loop(s, ellipse(x + 54, 104, 3, 4, 10), 0.9);
	});
	out += face(s, x + 50, 42);
	return out;
}

function ghost(s: Sheet, x: number): string {
	let out = shoes(s, x + 50);
	out += above(s, () => {
		const hem: P[] = [];
		for (let i = 0; i <= 8; i++) hem.push([x + 84 - i * 8.5, 162 + (i % 2 ? -5 : 2)]);
		const sheetShape: P[] = [...arc(x + 50, 46, 28, 32, 180, 360, 18), [x + 80, 70], [x + 94, 80], [x + 90, 90], [x + 80, 92], ...hem, [x + 20, 92], [x + 10, 90], [x + 6, 80], [x + 20, 70]];
		dab(s, sheetShape, WHITE);
		loop(s, sheetShape, 1.6);
		for (const dx of [36, 64]) draw(s, [[x + dx, 96], [x + dx + 2, 150]], 0.6);
		loop(s, ellipse(x + 50, 44, 16, 19, 28), 1.2);
	});
	out += face(s, x + 50, 44);
	return out;
}

function actor(): string {
	const s = sheet(8301);
	const marks = king(s, 0) + cow(s, 100) + tree(s, 200) + ghost(s, 300);
	return finish(s, '0 0 400 170', [], marks);
}

// The curtain, 156 x 198: rings along the rail, pleats, and a wavy hem. It is squeezed sideways when drawn back.
function curtain(): string {
	const s = sheet(8401);
	const hem: P[] = [];
	for (let x = 156; x >= 0; x -= 6.5) hem.push([x, 194 + Math.sin(x / 6.5) * 2.5]);
	const cloth: P[] = [[0, 4], [156, 4], ...hem];
	s.wash += `<path fill="${CURTAIN}" d="${pathOf(cloth, true)}"/>`;
	dab(s, cloth, CURTAIN);
	const marks = onAccent(s, () => {
		loop(s, cloth, 1.5);
		for (let x = 13; x < 156; x += 13) {
			draw(s, [[x, 6], [x - 1.5, 70], [x + 1, 130], [x - 0.5, 192]], 0.8);
			if ((x / 13) % 2) shade(s, [[x - 2, 8], [x + 4, 8], [x + 4, 190], [x - 2, 190]], -0.9, 2.2);
		}
		for (let x = 6.5; x < 156; x += 13) loop(s, ellipse(x, 4, 3, 3, 10), 0.9);
	});
	return finish(s, '0 0 156 198', [], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// His shadow on the curtain while he changes, 3 frames of 100 x 170: hauling something over his head, hopping into a leg, ducking into a hood.
function shadow(): string {
	const frames: P[][][] = [
		[ellipse(50, 30, 12, 14, 18), [[36, 50], [64, 50], [70, 120], [60, 166], [54, 166], [50, 128], [46, 166], [40, 166], [30, 120]], [[38, 52], [20, 14], [28, 10], [44, 50]], [[62, 52], [80, 14], [72, 10], [56, 50]]],
		[ellipse(42, 40, 12, 14, 18), [[30, 58], [58, 58], [66, 118], [58, 166], [50, 166], [48, 126], [42, 118], [30, 120], [26, 112]], [[54, 120], [84, 104], [88, 110], [60, 128]], [[34, 62], [10, 84], [14, 90], [38, 74]], [[56, 62], [76, 70], [74, 76], [54, 72]]],
		[ellipse(60, 70, 13, 14, 18), [[30, 74], [70, 74], [76, 130], [66, 166], [58, 166], [52, 136], [44, 136], [38, 166], [30, 166], [24, 130]], [[50, 56], [54, 36], [62, 34], [60, 56]], [[64, 58], [80, 40], [84, 46], [70, 62]]],
	];
	const paths = frames.flatMap((parts, i) => parts.map((pts) => `<path d="${pathOf(pts.map(([px, py]) => [px + i * 100, py] as P), true)}"/>`)).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 170"><g fill="${DARK}">${paths}</g></svg>`;
}

write('st-quick-change-booth', booth());
write('st-quick-change-actor', actor());
write('st-quick-change-curtain', curtain());
write('st-quick-change-shadow', shadow());
