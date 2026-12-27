// The foil pack for API routes "one function answers a request": the sealed pack's body, its pink tear strip, a sprite of six monster cards and a card back, and the rare card's sparkles.
// Run from website/: node --experimental-strip-types scripts/example-art/api-endpoint-r6-foilpack.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const CARD = '#fbf6ea';
const GOLD = '#f0c766';
const FOIL = '#d5dae6';
const LILAC = '#c9b8ea';
const BLUE = '#a9d3ee';
const MINT = '#b9e3c6';
const PEACH = '#f6c9a4';
const GREY = '#cfcac0';
const WAX = '#f4e2b8';
const CUP = '#9fd0e8';

const move = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy] as P);
const star = (cx: number, cy: number, r: number, k = 0.45): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const d = i % 2 ? r * k : r;
		return [cx + Math.cos(a) * d, cy + Math.sin(a) * d] as P;
	});
const spark = (s: Sheet, cx: number, cy: number, r: number, w = 0.9) => {
	draw(s, [[cx - r, cy], [cx + r, cy]], w);
	draw(s, [[cx, cy - r], [cx, cy + r]], w);
};
// A wobbly fur edge round an ellipse: short tufts out and back.
const fur = (cx: number, cy: number, rx: number, ry: number, n: number, out = 2.2): P[] =>
	Array.from({ length: n * 2 }, (_, i) => {
		const a = (i / (n * 2)) * Math.PI * 2;
		const k = i % 2 ? 1 : 1 + out / Math.min(rx, ry);
		return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as P;
	});
const eyes = (s: Sheet, x: number, y: number, gap: number, r = 2.6) => {
	for (const ex of [x - gap / 2, x + gap / 2]) {
		dab(s, ellipse(ex, y, r, r * 1.1, 14), '#ffffff');
		loop(s, ellipse(ex, y, r, r * 1.1, 14), 0.9);
		dot(s, ex + 0.5, y + 0.4, r * 0.45);
	}
};

// A card is 112 x 156: a name band at the top (the page writes the name), the art window, two lines of small print and the rarity mark.
const W = 112;
const H = 156;
const WINDOW = (ox: number) => roundRect(ox + 10, 30, ox + 102, 112, 4, 4);

function frame(s: Sheet, ox: number, back: string, rare = false) {
	const face = roundRect(ox + 2, 2, ox + W - 2, H - 2, 9, 5);
	dab(s, face, rare ? GOLD : CARD);
	loop(s, face, 1.6);
	loop(s, roundRect(ox + 6, 6, ox + W - 6, H - 6, 6, 4), 0.7);
	const band = roundRect(ox + 10, 9, ox + 102, 26, 4, 4);
	dab(s, band, '#ffffff');
	loop(s, band, 0.9);
	dab(s, WINDOW(ox), back);
	loop(s, WINDOW(ox), 1.2);
	for (const [y, to] of [[122, 92], [130, 78], [138, 60]] as const) draw(s, [[ox + 14, y], [ox + to, y]], 0.5);
	if (rare) {
		for (const [x, y] of [[ox + 92, 140], [ox + 14, 146]] as const) {
			dab(s, star(x, y, 6), YELLOW);
			loop(s, star(x, y, 6), 0.9);
		}
		for (const [x, y] of [[ox + 6, 30], [ox + 106, 70], [ox + 6, 104]] as const) spark(s, x, y, 2.5, 0.7);
	} else {
		dab(s, ellipse(ox + 94, 140, 3.4, 3.4, 14), '#ffffff');
		loop(s, ellipse(ox + 94, 140, 3.4, 3.4, 14), 0.9);
		dot(s, ox + 94, 140, 1.4);
	}
}

// Under the bed: a ball of grey fluff with long ears.
function dustBunny(s: Sheet, ox: number) {
	const cx = ox + 56;
	for (const [x, tilt] of [[cx - 10, -1], [cx + 8, 1]] as const) {
		const ear: P[] = [[x - 4, 64], [x - 3 + tilt * 4, 40], [x + 3 + tilt * 6, 38], [x + 5, 62]];
		dab(s, ear, GREY);
		loop(s, ear, 1.1);
		draw(s, [[x + tilt * 3, 58], [x + tilt * 4.5, 44]], 0.6);
	}
	const body = fur(cx, 80, 24, 20, 22, 2.6);
	dab(s, body, GREY);
	loop(s, body, 1.2);
	shade(s, arc(cx, 80, 22, 18, 20, 160, 10), -0.7, 3);
	eyes(s, cx, 76, 13, 3.2);
	draw(s, arc(cx, 84, 3, 2, 20, 160, 6), 0.9);
	for (const x of [cx - 12, cx + 12]) loop(s, ellipse(x, 101, 5, 2.6, 12), 0.9);
	for (const [x, y] of [[ox + 20, 42], [ox + 92, 50], [ox + 88, 98], [ox + 22, 92]] as const) loop(s, ellipse(x, y, 1.8, 1.6, 8), 0.6);
}

// Lives in the dryer: a striped sock with a face where the toe is.
function sockGoblin(s: Sheet, ox: number) {
	const sock: P[] = [[ox + 38, 38], [ox + 62, 38], [ox + 62, 78], [ox + 82, 88], ...arc(ox + 80, 96, 10, 10, -60, 90, 8), [ox + 52, 106], ...arc(ox + 46, 92, 12, 14, 90, 200, 8)];
	dab(s, sock, '#ffffff');
	for (const y of [46, 58]) dab(s, [[ox + 38, y], [ox + 62, y], [ox + 62, y + 6], [ox + 38, y + 6]], PINK);
	loop(s, sock, 1.3);
	draw(s, [[ox + 36, 38], [ox + 64, 38]], 1.6);
	for (const y of [46, 52, 58, 64]) draw(s, [[ox + 38, y], [ox + 62, y]], 0.6);
	eyes(s, ox + 68, 88, 10, 3);
	const mouth: P[] = [[ox + 58, 98], [ox + 84, 96]];
	draw(s, mouth, 1.1);
	for (let x = 61; x < 82; x += 5) draw(s, [[ox + x, 97.5], [ox + x + 1.5, 101], [ox + x + 3, 97.4]], 0.7);
	draw(s, [[ox + 39, 78], [ox + 30, 72], [ox + 26, 76]], 1.1);
	draw(s, [[ox + 61, 72], [ox + 70, 66], [ox + 74, 69]], 1.1);
}

// In the good china: a small kraken in a teacup, arms over the rim.
function teacupKraken(s: Sheet, ox: number) {
	const cx = ox + 56;
	const head: P[] = arc(cx, 66, 16, 18, 180, 360, 14);
	dab(s, [...head, [cx + 16, 78], [cx - 16, 78]], LILAC);
	loop(s, [...head, [cx + 16, 78], [cx - 16, 78]], 1.2);
	eyes(s, cx, 64, 12, 3.4);
	for (const side of [-1, 1]) {
		const arm: P[] = [[cx + side * 14, 76], [cx + side * 24, 70], [cx + side * 30, 74], [cx + side * 28, 80]];
		draw(s, arm, 2.6);
		loop(s, ellipse(cx + side * 26, 81, 2.4, 2.4, 10), 0.8);
	}
	const cup: P[] = [[cx - 26, 78], [cx + 26, 78], ...arc(cx, 78, 26, 22, 0, 180, 14)];
	dab(s, cup, CUP);
	loop(s, cup, 1.3);
	loop(s, ellipse(cx, 78, 26, 3, 20), 0.9);
	draw(s, arc(cx + 28, 86, 6, 7, -80, 90, 8), 1.4);
	for (const x of [-12, 0, 12]) dab(s, star(cx + x, 90, 3), PINK);
	const saucer = ellipse(cx, 101, 36, 5, 22);
	dab(s, saucer, '#ffffff');
	loop(s, saucer, 1.1);
	draw(s, [[cx - 8, 46], [cx - 6, 40], [cx - 9, 34]], 0.7);
	draw(s, [[cx + 6, 46], [cx + 8, 40], [cx + 5, 34]], 0.7);
}

// On the windowsill: a candle with a face, its flame for hair.
function candleImp(s: Sheet, ox: number) {
	const cx = ox + 56;
	const flame: P[] = [[cx, 32], [cx + 9, 46], [cx + 6, 56], [cx - 6, 56], [cx - 9, 46]];
	dab(s, flame, YELLOW);
	loop(s, flame, 1.1);
	loop(s, [[cx, 42], [cx + 3.5, 50], [cx - 3.5, 50]], 0.7);
	draw(s, [[cx, 56], [cx, 60]], 1.1);
	const body: P[] = [[cx - 15, 60], [cx + 15, 60], [cx + 15, 100], [cx - 15, 100]];
	dab(s, body, WAX);
	loop(s, body, 1.3);
	for (const [x, len] of [[-9, 12], [2, 8], [10, 16]] as const) {
		loop(s, [[cx + x - 2.5, 60], [cx + x + 2.5, 60], [cx + x + 2.5, 60 + len], ...arc(cx + x, 60 + len, 2.5, 2.5, 0, 180, 5)], 0.8);
	}
	for (const side of [-1, 1]) draw(s, [[cx + side * 10, 62], [cx + side * 13, 55], [cx + side * 9, 58]], 1);
	eyes(s, cx, 80, 11, 2.8);
	draw(s, arc(cx, 87, 4, 2.6, 10, 170, 6), 1);
	shade(s, [[cx + 6, 64], [cx + 14, 64], [cx + 14, 98], [cx + 6, 98]], -0.9, 2.6);
	const dish = ellipse(cx, 102, 24, 4.5, 20);
	dab(s, dish, PEACH);
	loop(s, dish, 1.1);
	draw(s, arc(cx + 26, 101, 5, 4, -90, 90, 6), 1.1);
}

// Behind the milk: a small yeti with frost on his fur, holding a carton.
function fridgeYeti(s: Sheet, ox: number) {
	const cx = ox + 54;
	const body = fur(cx, 78, 22, 26, 20, 2.4);
	dab(s, body, '#ffffff');
	loop(s, body, 1.2);
	for (const side of [-1, 1]) loop(s, [[cx + side * 8, 54], [cx + side * 14, 44], [cx + side * 15, 54]], 1);
	const face = ellipse(cx, 70, 12, 10, 16);
	dab(s, face, BLUE);
	loop(s, face, 1);
	eyes(s, cx, 68, 10, 2.6);
	draw(s, arc(cx, 75, 3.5, 2, 200, 340, 6), 0.9);
	const carton: P[] = [[cx + 10, 80], [cx + 26, 80], [cx + 26, 104], [cx + 10, 104]];
	dab(s, carton, '#ffffff');
	loop(s, carton, 1.1);
	loop(s, [[cx + 10, 80], [cx + 18, 72], [cx + 26, 80]], 1);
	dab(s, [[cx + 12, 88], [cx + 24, 88], [cx + 24, 96], [cx + 12, 96]], BLUE);
	draw(s, [[cx + 4, 86], [cx + 12, 90]], 1.2);
	for (const x of [cx - 12, cx + 2]) loop(s, ellipse(x, 104, 6, 3, 12), 0.9);
	for (const [x, y] of [[ox + 20, 40], [ox + 90, 44], [ox + 22, 96]] as const) {
		spark(s, x, y, 3, 0.7);
		draw(s, [[x - 2, y - 2], [x + 2, y + 2]], 0.5);
		draw(s, [[x - 2, y + 2], [x + 2, y - 2]], 0.5);
	}
}

// The rare one: a fat dragon asleep on a box in the attic, one eye open.
function atticDragon(s: Sheet, ox: number) {
	const cx = ox + 56;
	const box: P[] = [[cx - 30, 90], [cx + 30, 90], [cx + 30, 110], [cx - 30, 110]];
	dab(s, box, PEACH);
	loop(s, box, 1.1);
	draw(s, [[cx - 30, 96], [cx + 30, 96]], 0.6);
	draw(s, [[cx - 4, 90], [cx - 4, 96]], 0.7);
	for (const side of [-1, 1]) {
		const wing: P[] = [[cx + side * 10, 62], [cx + side * 34, 40], [cx + side * 30, 54], [cx + side * 38, 58], [cx + side * 28, 66], [cx + side * 32, 74], [cx + side * 16, 76]];
		dab(s, wing, MINT);
		loop(s, wing, 1.1);
		draw(s, [[cx + side * 12, 66], [cx + side * 31, 46]], 0.6);
	}
	const tail: P[] = [[cx + 18, 88], [cx + 34, 84], [cx + 40, 74], [cx + 36, 70]];
	draw(s, tail, 2.4);
	loop(s, [[cx + 36, 70], [cx + 42, 64], [cx + 40, 72]], 0.9);
	const body = ellipse(cx, 76, 22, 16, 24);
	dab(s, body, MINT);
	loop(s, body, 1.3);
	const belly = ellipse(cx, 80, 12, 10, 18);
	dab(s, belly, YELLOW);
	loop(s, belly, 0.9);
	for (const y of [75, 80, 85]) draw(s, [[cx - 9, y], [cx + 9, y]], 0.5);
	const head = ellipse(cx - 2, 52, 15, 12, 20);
	dab(s, head, MINT);
	loop(s, head, 1.3);
	for (const side of [-1, 1]) loop(s, [[cx - 2 + side * 6, 42], [cx - 2 + side * 10, 32], [cx - 2 + side * 12, 43]], 1);
	loop(s, ellipse(cx - 8, 52, 3.2, 3.4, 12), 0.9);
	dot(s, cx - 7.4, 52.6, 1.5);
	draw(s, arc(cx + 5, 52, 3.4, 1.6, 10, 170, 6), 1);
	for (const x of [cx - 8, cx + 4]) dot(s, x, 58, 0.8);
	draw(s, arc(cx - 2, 60, 5, 2, 20, 160, 6), 0.8);
	for (const [x, y] of [[cx + 14, 34], [cx + 20, 28]] as const) loop(s, ellipse(x, y, 2 + (y === 28 ? 1 : 0), 2, 10), 0.6);
	for (const [x, y] of [[ox + 18, 40], [ox + 94, 92], [ox + 20, 80]] as const) {
		dab(s, star(x, y, 4), YELLOW);
		loop(s, star(x, y, 4), 0.7);
	}
}

// The back every card shares: a lilac face, a lattice and an eye.
function back(s: Sheet, ox: number) {
	const face = roundRect(ox + 2, 2, ox + W - 2, H - 2, 9, 5);
	dab(s, face, LILAC);
	loop(s, face, 1.6);
	const inner = roundRect(ox + 10, 10, ox + W - 10, H - 10, 5, 4);
	loop(s, inner, 0.9);
	const lattice: P[] = [[ox + 12, 12], [ox + W - 12, 12], [ox + W - 12, H - 12], [ox + 12, H - 12]];
	shade(s, lattice, 0.8, 8);
	shade(s, lattice, -0.8, 8);
	const disc = ellipse(ox + 56, 78, 26, 26, 28);
	dab(s, disc, PINK);
	loop(s, disc, 1.3);
	const eye: P[] = [...arc(ox + 56, 88, 20, 16, 205, 335, 10), ...arc(ox + 56, 68, 20, 16, 25, 155, 10)];
	dab(s, eye, '#ffffff');
	loop(s, eye, 1.1);
	loop(s, ellipse(ox + 56, 78, 6.5, 6.5, 16), 1);
	dot(s, ox + 56, 78, 3);
	for (const a of [0, 60, 120, 180, 240, 300]) {
		const r = (a * Math.PI) / 180;
		draw(s, [[ox + 56 + Math.cos(r) * 29, 78 + Math.sin(r) * 29], [ox + 56 + Math.cos(r) * 35, 78 + Math.sin(r) * 35]], 1);
	}
}

const MONSTERS: [(s: Sheet, ox: number) => void, string, boolean][] = [
	[dustBunny, '#e9e4f6', false],
	[sockGoblin, BLUE, false],
	[teacupKraken, PEACH, false],
	[candleImp, LILAC, false],
	[fridgeYeti, MINT, false],
	[atticDragon, PINK, true],
];

// Seven frames: the six monsters in the endpoint's order, then the back.
function cards(): string {
	const s = sheet(7301);
	const marks = onAccent(s, () => {
		MONSTERS.forEach(([monster, colour, rare], i) => {
			frame(s, i * W, colour, rare);
			monster(s, i * W);
		});
		back(s, 6 * W);
	});
	return finish(s, `0 0 ${W * 7} ${H}`, [], marks);
}

// The pack is 152 x 252; this is its body under the strip, 152 x 224.
function pack(): string {
	const s = sheet(7401);
	const marks = onAccent(s, () => {
		const top: P[] = Array.from({ length: 31 }, (_, i) => [2 + i * 4.93, i % 2 ? 2.5 : 0.5] as P);
		const body: P[] = [...top, [150, 204], [2, 204]];
		dab(s, body, FOIL);
		for (const [x, w, colour] of [[18, 16, PINK], [62, 10, YELLOW], [104, 18, BLUE]] as const) {
			dab(s, [[x, 6], [x + w, 6], [x + w - 30, 200], [x - 30, 200]].map(([px, py]) => [Math.max(4, Math.min(148, px)), py] as P), colour);
		}
		loop(s, body, 1.5);
		for (let x = 4; x < 150; x += 7) draw(s, [[x, 8], [x + 3, 8]], 0.6);
		const crimp: P[] = [[2, 204], [150, 204], [150, 222], [2, 222]];
		dab(s, crimp, FOIL);
		loop(s, crimp, 1.3);
		for (let x = 6; x < 150; x += 4) draw(s, [[x, 206], [x, 220]], 0.5);
		const burst = star(76, 92, 52, 0.72).flatMap((p, i, all) => {
			const q = all[(i + 1) % all.length] ?? p;
			return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as P];
		});
		dab(s, burst, YELLOW);
		loop(s, burst, 1.2);
		const head = ellipse(76, 98, 30, 24, 24);
		dab(s, head, MINT);
		loop(s, head, 1.4);
		for (const side of [-1, 1]) loop(s, [[76 + side * 12, 78], [76 + side * 22, 58], [76 + side * 26, 80]], 1.2);
		loop(s, ellipse(64, 96, 7, 7.5, 16), 1.2);
		dot(s, 65, 97, 3.4);
		draw(s, arc(88, 96, 7, 3.4, 10, 170, 6), 1.4);
		for (const x of [66, 86]) dot(s, x, 110, 1.4);
		shade(s, arc(76, 98, 28, 22, 20, 160, 12), -0.8, 3);
		const ribbon: P[] = [[14, 158], [138, 158], [130, 168], [138, 178], [14, 178], [22, 168]];
		dab(s, ribbon, LILAC);
		loop(s, ribbon, 1.2);
		for (const [x, colour] of [[56, PINK], [76, YELLOW], [96, BLUE]] as const) {
			const c = move(roundRect(-5, -7, 5, 7, 1.5, 3), x, 168);
			dab(s, c, colour);
			loop(s, c, 0.9);
		}
		for (const [x, y] of [[22, 40], [130, 44], [24, 140], [128, 136]] as const) {
			dab(s, star(x, y, 6), '#ffffff');
			loop(s, star(x, y, 6), 0.9);
		}
		shade(s, [[120, 12], [148, 12], [148, 200], [120, 200]], -0.9, 3.2);
	});
	return finish(s, '0 0 152 224', [], marks);
}

// The pink tear strip, 152 x 28: a crimped top, a notch on the left and ridges.
function strip(): string {
	const s = sheet(7501);
	const marks = onAccent(s, () => {
		const top: P[] = Array.from({ length: 31 }, (_, i) => [2 + i * 4.93, i % 2 ? 4 : 1.5] as P);
		const band: P[] = [...top, [150, 27], [10, 27], [2, 21]];
		dab(s, band, PINK);
		loop(s, band, 1.4);
		for (let x = 12; x < 148; x += 4) draw(s, [[x, 6], [x, 24]], 0.5);
		draw(s, [[2, 21], [10, 27]], 1.1);
		for (let x = 16; x < 50; x += 7) draw(s, [[x, 15], [x + 4, 15]], 1);
		loop(s, [[52, 11], [60, 15], [52, 19]], 1);
	});
	return finish(s, '0 0 152 28', [], marks);
}

// What the rare card throws off when it lands face up: stars round its edge and short rays.
function sparkles(): string {
	const s = sheet(7601);
	const marks = onAccent(s, () => {
		for (const [x, y, r] of [[-6, 10, 11], [112, 4, 9], [120, 112, 12], [-10, 128, 8], [56, -12, 7], [64, 166, 8], [118, 58, 6], [-12, 66, 6]] as const) {
			dab(s, star(x, y, r, 0.32), YELLOW);
			loop(s, star(x, y, r, 0.32), 1);
		}
		for (let a = 0; a < 360; a += 30) {
			const r = (a * Math.PI) / 180;
			const [cx, cy] = [56, 78];
			const reach = (k: number): P => [cx + Math.cos(r) * 70 * k, cy + Math.sin(r) * 92 * k];
			draw(s, [reach(1), reach(1.14)], 1.2);
		}
	});
	return finish(s, `-24 -24 ${W + 48} ${H + 48}`, [], marks);
}

// The picked card's mark: four pink photo corners, as a collector mounts a card in a binder, and a pin star.
function pick(): string {
	const s = sheet(7701);
	const marks = onAccent(s, () => {
		const corners: P[][] = [
			[[-6, -6], [30, -6], [-6, 30]],
			[[W + 6, -6], [W - 30, -6], [W + 6, 30]],
			[[-6, H + 6], [30, H + 6], [-6, H - 30]],
			[[W + 6, H + 6], [W - 30, H + 6], [W + 6, H - 30]],
		];
		for (const corner of corners) {
			dab(s, corner, PINK);
			loop(s, corner, 1.3);
		}
		dab(s, star(W / 2, -4, 11, 0.42), PINK);
		loop(s, star(W / 2, -4, 11, 0.42), 1.2);
	});
	return finish(s, `-12 -18 ${W + 24} ${H + 30}`, [], marks);
}

write('api-foilpack-pick', pick());
write('api-foilpack-cards', cards());
write('api-foilpack-pack', pack());
write('api-foilpack-strip', strip());
write('api-foilpack-shine', sparkles());
