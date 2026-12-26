// The instant camera for the Async "show something while you wait" sample: a sunny room, a ginger cat posing four ways, an instant camera seen from behind, its print, the grey undeveloped picture, the four photos (the cat mid-yawn every time) and the pile of prints.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The room is 240 x 300 with the table's back edge at y 150. The cat's cell is drawn at x 116 to 236, y 54 to 174; the camera at x 20 to 140, y 208 to 291; the pile at x 148 to 238, y 220 to 288.
const TABLE = 150;
const GINGER = '#f2b27a';
const WHITE = '#fbf6ea';
const WALL = '#cfe3ef';

type Pose = 'sit' | 'paw' | 'loaf' | 'look';
const POSES: Pose[] = ['sit', 'paw', 'loaf', 'look'];

function room(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	let marks = '';

	// The window, with a hill, a tree and the sun outside, and its sill.
	const pane = box(16, 22, 100, 112);
	dab(s, pane, WALL);
	const hill: P[] = [[18, 92], [44, 80], [72, 86], [98, 74], [98, 110], [18, 110]];
	dab(s, hill, GREEN);
	const sun = ellipse(80, 42, 9, 9, 16);
	dab(s, sun, YELLOW);
	marks += onAccent(s, () => {
		loop(s, sun, 1);
		draw(s, [[18, 92], [44, 80], [72, 86], [98, 74]], 1);
		draw(s, [[36, 84], [36, 64]], 1.3);
		loop(s, ellipse(36, 58, 9, 8, 16), 1.1);
		for (const [x, y] of [[60, 96], [82, 90], [30, 102]] as P[]) draw(s, [[x - 3, y], [x, y - 3], [x + 3, y]], 0.7);
		draw(s, [[30, 36], [34, 34], [38, 36]], 0.8);
	});
	loop(s, box(12, 18, 104, 116), 1.9);
	draw(s, [[58, 18], [58, 116]], 1.5);
	draw(s, [[12, 66], [104, 66.4]], 1.5);
	loop(s, box(6, 116, 110, 123), 1.5);
	shade(s, box(8, 123, 108, 130), -0.9, 1.8);

	// A frame on the wall with a fish in it, hung from a nail.
	loop(s, box(150, 22, 190, 54), 1.4);
	loop(s, box(154, 26, 186, 50), 0.7);
	draw(s, [[158, 38], [168, 32], [176, 38], [168, 44], [158, 38]], 1);
	draw(s, [[176, 38], [182, 33], [182, 43], [176, 38]], 1);
	dot(s, 164, 37, 0.9);
	draw(s, [[156, 22], [170, 12], [184, 22]], 0.8);
	dot(s, 170, 12, 1.4);

	// The table: its back edge, the wood grain and the shadow under its edge.
	const top: P[] = [[0, TABLE], [240, TABLE], [240, 300], [0, 300]];
	paper.push(top);
	draw(s, [[0, TABLE], [240, TABLE + 0.4]], 1.9);
	for (const [x0, y, x1] of [[6, 168, 48], [150, 162, 226], [60, 196, 110], [186, 206, 236], [4, 296, 30], [140, 298, 200], [8, 240, 18]] as const) draw(s, [[x0, y], [x1, y + 0.6]], 0.5);
	shade(s, box(0, TABLE - 9, 240, TABLE - 1), -0.9, 3.4);
	return finish(s, '0 0 240 300', paper, marks);
}

// One cat in a 100 x 100 cell centred at x 50 with its feet on y 92: posing, or in a photo, mid-yawn.
function cat(s: Sheet, ox: number, pose: Pose, yawn: boolean, k = 1): string {
	const at = (pts: P[]): P[] => pts.map(([x, y]) => [ox + 50 + (x - 50) * k, 96 + (y - 96) * k] as P);
	const loaf = pose === 'loaf';
	const [hx, hy] = loaf ? [34, 62] : pose === 'look' ? [50, 37] : [50, 38];
	const [rx, ry] = pose === 'look' ? [18, 16] : [16, 14];
	const tilt = pose === 'look' ? 0.18 : pose === 'paw' ? -0.08 : 0;

	const cushion = at(ellipse(52, 93, 40, 7, 24));
	dab(s, cushion, PINK);
	const body = at(
		loaf
			? ellipse(56, 80, 32, 13, 30)
			: [[40, 50], [33, 62], [29, 78], [30, 90], [40, 93], [60, 93], [70, 90], [71, 78], [67, 62], [60, 50]],
	);
	const ear = (side: number): P[] => {
		const base = (a: number): P => [hx + Math.cos(a + tilt) * rx * side, hy - Math.abs(Math.sin(a + tilt)) * ry];
		const b0 = base(0.55);
		const b1 = base(1.25);
		const tip: P = [(b0[0] + b1[0]) / 2 + side * 3, hy - ry - 9 + side * tilt * 8];
		return at([b0, tip, b1]);
	};
	const head = at(ellipse(hx, hy, rx, ry, 30));
	const leg = pose === 'paw' ? at([[58, 68], [69, 46], [78, 44], [76, 49], [63, 72]]) : [];
	for (const shape of [body, ear(-1), ear(1), head, leg]) if (shape.length) dab(s, shape, GINGER);

	return onAccent(s, () => {
		loop(s, cushion, 1.2);
		// The tail curls round the front, or lies along the cushion.
		if (loaf) draw(s, at([[88, 84], [94, 90], [80, 94], [60, 95]]), 1.6);
		else draw(s, at([[70, 86], [80, 90], [78, 96], [58, 97], [44, 96]]), 1.6);
		loop(s, body, 1.6);
		if (!loaf) {
			for (const x of [44, 56]) draw(s, at([[x, 68], [x - 0.5, 92]]), 1.1);
			for (const x of [44, 56]) draw(s, at(arc(x, 92, 3.4, 2, 180, 360, 6)), 1);
		} else {
			draw(s, at([[30, 90], [44, 91]]), 1.1);
		}
		if (pose === 'paw') {
			draw(s, at([[58, 68], [66, 56], [69, 46]]), 1.2);
			draw(s, at([[63, 72], [71, 58], [76, 48]]), 1.2);
			loop(s, at(ellipse(73, 44, 5, 4.4, 12)), 1.2);
			for (const dx of [-1.6, 1.6]) draw(s, at([[73 + dx, 41], [73 + dx, 43]]), 0.7);
		}
		// Stripes on the back and the top of the head.
		const stripes = loaf ? [[50, 68, 52, 76], [62, 68, 62, 76], [74, 70, 72, 78]] : [[34, 68, 40, 70], [34, 76, 40, 78], [66, 68, 60, 70], [66, 76, 60, 78]];
		for (const [x0, y0, x1, y1] of stripes) draw(s, at([[x0, y0], [x1, y1]]), 1.2);
		shade(s, loaf ? at(ellipse(60, 84, 24, 6, 16)) : at([[58, 54], [66, 62], [70, 78], [69, 90], [60, 92]]), -0.9, 2.2);
		for (const side of [-1, 1]) loop(s, ear(side), 1.4);
		loop(s, head, 1.6);
		for (const dx of [-4, 0, 4]) draw(s, at([[hx + dx, hy - ry + 2], [hx + dx * 0.8, hy - ry + 6]]), 0.9);

		const ey = hy - 2;
		const ex = rx * 0.45;
		for (const side of [-1, 1]) {
			const x = hx + side * ex;
			if (yawn) draw(s, at(arc(x, ey - 1, 4, 2.4, 20, 160, 8)), 1.3);
			else {
				loop(s, at(ellipse(x, ey, 3.4, 3.8, 12)), 1);
				const [px, py] = at([[x + (pose === 'look' ? 0 : 0.8), ey + 0.5]])[0] ?? [0, 0];
				dot(s, px, py, 1.5 * k);
			}
		}
		const ny = hy + 3;
		draw(s, at([[hx - 2, ny], [hx + 2, ny], [hx, ny + 2.2], [hx - 2, ny]]), 1);
		if (yawn) {
			const mouth = at(ellipse(hx, ny + 9, 7, 8.4, 20));
			dab(s, mouth, PINK);
			loop(s, mouth, 1.4);
			draw(s, at([[hx - 4.6, ny + 3.4], [hx - 3.4, ny + 7.4]]), 1);
			draw(s, at([[hx + 4.6, ny + 3.4], [hx + 3.4, ny + 7.4]]), 1);
			draw(s, at(arc(hx, ny + 16, 4.2, 2.4, 200, 340, 6)), 0.9);
		} else {
			draw(s, at([[hx, ny + 2.2], [hx, ny + 4], [hx - 3, ny + 5.5]]), 0.9);
			draw(s, at([[hx, ny + 4], [hx + 3, ny + 5.5]]), 0.9);
		}
		for (const side of [-1, 1])
			for (const dy of [-1.5, 1.5]) draw(s, at([[hx + side * 7, ny + 2 + dy], [hx + side * 18, ny + dy * 2.4]]), 0.6);
	});
}

// The live cat, four poses side by side, 400 x 100.
function poses(): string {
	const s = sheet(7301);
	let marks = '';
	POSES.forEach((pose, i) => (marks += cat(s, i * 100, pose, false)));
	return finish(s, '0 0 400 100', [], marks);
}

// The four photos, 100 x 100 each: the same poses on the wall's blue, every one mid-yawn.
function shots(): string {
	const s = sheet(7401);
	let marks = '';
	POSES.forEach((pose, i) => {
		const ox = i * 100;
		s.wash += `<path fill="${WALL}" d="M${ox} 0h100v100h-100Z"/>`;
		marks += onAccent(s, () => {
			draw(s, [[ox, 72], [ox + 100, 72.4]], 0.7);
			shade(s, box(ox + 2, 2, ox + 14, 98), -0.9, 2.6);
		});
		marks += cat(s, ox, pose, true, 1.15);
	});
	return finish(s, '0 0 400 100', [], marks);
}

// The print: white card, square window, deep bottom edge for the caption, 52 x 62.
function print(): string {
	const s = sheet(7501);
	const card = roundRect(1, 1, 51, 61, 2);
	dab(s, card, WHITE);
	const marks = onAccent(s, () => {
		loop(s, card, 1.2);
		loop(s, box(4, 4, 48, 48), 0.8);
	});
	return finish(s, '0 0 52 62', [], marks);
}

// The picture before it has developed: a dark grey square, 44 x 44.
function grey(): string {
	const s = sheet(7601);
	s.wash += `<path fill="#77786f" opacity=".85" d="M0 0H44V44H0Z"/>`;
	const marks = onAccent(s, () => {
		shade(s, box(1, 1, 43, 43), -0.9, 3.4);
	});
	return finish(s, '0 0 44 44', [], marks);
}

// The camera from behind, 104 x 72: the print slot along its top, the viewfinder, the counter and the strap.
function camera(): string {
	const s = sheet(7701);
	const body = roundRect(2, 12, 102, 70, 9);
	const top: P[] = [[8, 12], [14, 4], [90, 4], [96, 12]];
	dab(s, body, BLUE);
	dab(s, top, BLUE);
	const finder = roundRect(12, 22, 34, 38, 4);
	dab(s, finder, '#3a3a36');
	const marks = onAccent(s, () => {
		loop(s, top, 1.4);
		draw(s, arc(52, 5, 22, 3.6, 180, 360, 14), 1.2);
		loop(s, body, 1.9);
		draw(s, [[24, 10], [80, 10.3]], 2.2);
		loop(s, finder, 1.3);
		draw(s, arc(23, 30, 5, 4, 200, 280, 6), 0.8);
		loop(s, roundRect(42, 30, 80, 62, 5), 1.1);
		loop(s, ellipse(70, 38, 4, 4, 12), 0.9);
		dot(s, 70, 38, 1);
		for (const x of [50, 56, 62]) draw(s, [[x, 54], [x, 58]], 0.8);
		draw(s, [[2, 30], [-2, 34], [-2, 50]], 1.3);
		shade(s, roundRect(86, 18, 100, 66, 6), -0.9, 1.8);
		shade(s, box(10, 64, 94, 69), -0.9, 1.6);
	});
	return finish(s, '0 0 104 72', [], marks);
}

// The shutter on top of the camera, 30 x 30.
function shutter(): string {
	const s = sheet(7801);
	const button = ellipse(15, 15, 12, 12, 24);
	dab(s, button, '#e07a6a');
	const marks = onAccent(s, () => {
		loop(s, button, 1.6);
		loop(s, ellipse(15, 15, 8, 8, 18), 0.8);
		draw(s, arc(15, 15, 9.6, 9.6, 200, 260, 6), 0.9);
	});
	return finish(s, '0 0 30 30', [], marks);
}

// The pile on the table, 80 x 60 a frame: none, then one to four prints, each a tiny yawning cat.
function pile(): string {
	const s = sheet(7901);
	let marks = '';
	const lay: [number, number, number][] = [[24, 30, -0.12], [44, 28, 0.1], [32, 22, 0.22], [50, 24, -0.2]];
	for (let f = 0; f < 5; f++)
		for (let k = 0; k < f; k++) {
			const [x, y, turn] = lay[k] ?? [40, 30, 0];
			const ox = f * 80 + x;
			const turnBy = ([px, py]: P): P => {
				const [dx, dy] = [px - ox, py - y];
				return [ox + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn)];
			};
			const card = roundRect(ox - 13, y - 15, ox + 13, y + 16, 1.5).map(turnBy);
			const window = box(ox - 11, y - 13, ox + 11, y + 9).map(turnBy);
			const face = ellipse(ox, y - 1, 5.4, 4.8, 14).map(turnBy);
			dab(s, card, WHITE);
			dab(s, window, WALL);
			dab(s, face, GINGER);
			marks += onAccent(s, () => {
				loop(s, card, 1.1);
				loop(s, window, 0.6);
				loop(s, face, 0.9);
				draw(s, [[ox - 4.6, y - 4], [ox - 3, y - 9], [ox - 1.4, y - 5]].map(turnBy), 0.8);
				draw(s, [[ox + 1.4, y - 5], [ox + 3, y - 9], [ox + 4.6, y - 4]].map(turnBy), 0.8);
				loop(s, ellipse(ox, y + 1.2, 1.8, 2.2, 8).map(turnBy), 0.7);
				shade(s, box(ox - 13, y + 16, ox + 13, y + 18).map(turnBy), -0.9, 1.4);
			});
		}
	return finish(s, '0 0 400 60', [], marks);
}

write('as-camera-room', room());
write('as-camera-cat', poses());
write('as-camera-shots', shots());
write('as-camera-print', print());
write('as-camera-grey', grey());
write('as-camera-body', camera());
write('as-camera-shutter', shutter());
write('as-camera-pile', pile());
