// The memory-lights toy for Links "your function can change the page", take 6: a chunky 1980s tabletop toy with a carry handle, an LED window, a speaker grille, four pads and a start key.
// Run from website/: node --experimental-strip-types scripts/example-art/links-navigate-r6-memtoy.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { DARK, box, finish, onAccent } from './computed-chain-kit.ts';

// Each pad: [x0, y0] of its 70 x 52 face, its colour unlit, and lit.
const PADS: [number, number, string, string][] = [
	[26, 90, '#e2b4c4', '#ff8cbc'],
	[104, 90, '#e4d293', '#ffdf3d'],
	[26, 150, '#abc4dc', '#6cc0ff'],
	[104, 150, '#acd2b2', '#6fe08f'],
];
const PAD_W = 70;
const PAD_H = 52;
const STRIPE = ['#f2a7c3', '#ffd84d', '#a9cdea'];

const face = (x: number, y: number, inset = 0) => roundRect(x + inset, y + inset, x + PAD_W - inset, y + PAD_H - inset, 7 - inset / 2);

// The toy on its table, 200 x 250: the body from y 34 to 236, the handle above it, the table at y 240.
function body(): string {
	const s = sheet(6601);
	const shell = roundRect(10, 34, 190, 236, 16);
	const handle: P[] = [...arc(100, 38, 50, 30, 180, 360, 20), ...arc(100, 38, 38, 19, 360, 180, 20)];
	const marks: string[] = [];
	loop(s, handle, 1.6);
	shade(s, [[134, 28], [148, 24], [149, 37], [137, 37]], -0.9, 2);
	loop(s, shell, 2.2);
	// The plastic's edge: a lip round the face and a shaded right side.
	loop(s, roundRect(16, 40, 184, 230, 12), 0.8);
	shade(s, [[184, 46], [190, 50], [190, 222], [184, 226]], -0.9, 2);
	// Three 1980s stripes along the bottom edge.
	STRIPE.forEach((colour, i) => dab(s, box(18, 207 + i * 5, 64, 210 + i * 5), colour));
	STRIPE.forEach((colour, i) => dab(s, box(136, 207 + i * 5, 182, 210 + i * 5), colour));
	for (const [x, y] of [[22, 45], [178, 45], [22, 225], [178, 225]] as const) {
		loop(s, ellipse(x, y, 2.4, 2.4, 12), 0.8);
		draw(s, [[x - 1.6, y], [x + 1.6, y]], 0.6);
	}
	// The LED window's bezel.
	loop(s, roundRect(24, 48, 124, 80, 5), 1.4);
	// The speaker grille.
	loop(s, ellipse(158, 64, 17, 17, 40), 1.4);
	for (let gx = -12; gx <= 12; gx += 5)
		for (let gy = -12; gy <= 12; gy += 5) if (Math.hypot(gx, gy) < 13) dot(s, 158 + gx, 64 + gy, 1.1);
	// The pads' wells: a seam round each.
	for (const [x, y] of PADS) loop(s, roundRect(x - 3, y - 3, x + PAD_W + 3, y + PAD_H + 3, 9), 1);
	// The start key's socket.
	loop(s, roundRect(72, 210, 128, 230, 10), 1);
	dab(s, roundRect(28, 52, 120, 76, 3), DARK);
	// Unlit pads: dull plastic, shaded.
	for (const [x, y, dull] of PADS) {
		dab(s, face(x, y), dull);
		marks.push(onAccent(s, () => {
			loop(s, face(x, y), 1.5);
			loop(s, face(x, y, 5), 0.7);
			shade(s, face(x, y, 1), -0.8, 4.2);
		}));
	}
	// The shadow on the table and the table's edge.
	shade(s, [[14, 236], [186, 236], [196, 242], [6, 242]], -0.3, 1.8);
	draw(s, [[0, 242], [200, 242.5]], 1.6);
	draw(s, [[0, 246.5], [200, 246.5]], 0.8);
	return finish(s, '0 0 200 250', [shell, handle], marks.join(''));
}

// The four pads lit, side by side, each in a 74 x 56 cell with a 2-unit margin: bright plastic with a sheen.
function lit(): string {
	const s = sheet(6701);
	const marks: string[] = [];
	PADS.forEach(([, , , bright], i) => {
		const x = i * (PAD_W + 4) + 2;
		dab(s, face(x, 2), bright);
		dab(s, roundRect(x + 9, 9, x + 34, 15, 3), '#fffdf5');
		marks.push(onAccent(s, () => {
			loop(s, face(x, 2), 1.5);
			loop(s, face(x, 2, 5), 0.7);
			draw(s, [[x + 42, 11], [x + 52, 11]], 0.9);
		}));
	});
	return finish(s, `0 0 ${(PAD_W + 4) * 4} ${PAD_H + 4}`, [], marks.join(''));
}

// The start key, 56 x 20: a dark rubber key.
function start(): string {
	const s = sheet(6801);
	const key = roundRect(1.5, 1.5, 54.5, 18.5, 8);
	dab(s, key, DARK);
	loop(s, key, 1.4);
	return finish(s, '0 0 56 20', [], `<path fill="none" stroke="#7a7266" stroke-width=".8" stroke-linecap="round" d="M9 5.2Q28 3.6 47 5.2"/>`);
}

write('links-memtoy-body', body());
write('links-memtoy-lit', lit());
write('links-memtoy-start', start());
