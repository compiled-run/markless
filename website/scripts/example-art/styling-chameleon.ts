// The chameleon for the Styling "the look changes when the state does" sample: a glass tank with sand, a leaf, a rock and a tartan rug on its floor, and one chameleon drawn in each of those four skins.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

// The tank is 240 x 300; its floor runs from y 126 to 278. The patches sit two by two, centred on x 66 and 174, y 166 and 240.
type Skin = 'sand' | 'leaf' | 'rock' | 'tartan';
const SKINS: Skin[] = ['sand', 'leaf', 'rock', 'tartan'];
const BASE: Record<Skin, string> = { sand: '#ecd3a0', leaf: '#a3cc8a', rock: '#c2bdb3', tartan: '#e27d6e' };
const LEAF = '#5f8f4c';

let clips = 0;

/** A loose wash in a colour, at an opacity of its own. */
const tint = (poly: P[], colour: string, seed: number, opacity = 0.85) => `<path fill="${colour}" opacity="${opacity}" d="${wash(poly, seed, 0.6, 1)}"/>`;
const band = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** One skin's pattern filling the box, in fixed colours: it always sits on its own pastel. */
function pattern(skin: Skin, x0: number, y0: number, x1: number, y1: number, seed: number): string {
	const s = sheet(seed);
	let out = tint(band(x0 - 4, y0 - 4, x1 + 4, y1 + 4), BASE[skin], seed, 1);
	if (skin === 'sand') {
		for (let y = y0; y < y1; y += 4.5)
			for (let x = x0 + ((y * 7) % 5); x < x1; x += 5.5) dot(s, x + ((x * y) % 3) - 1, y + ((x + y) % 2), 0.45 + ((x * 13 + y) % 5) * 0.08);
		for (let y = y0 + 2; y < y1; y += 9) for (let x = x0 + ((y * 3) % 7); x < x1; x += 11) out += `<circle cx="${x}" cy="${y}" r="1.1" fill="#fbf6ea"/>`;
	}
	if (skin === 'leaf') {
		for (let x = x0 - 40; x < x1; x += 9) draw(s, [[x, y1], [x + (y1 - y0) * 0.7, y0]], 0.6);
		for (let x = x0 - 40; x < x1; x += 18) out += tint([[x, y1], [x + 4, y1], [x + 4 + (y1 - y0) * 0.7, y0], [x + (y1 - y0) * 0.7, y0]], LEAF, seed + x, 0.35);
	}
	if (skin === 'rock') {
		for (let y = y0 + 3; y < y1; y += 8) for (let x = x0 + ((y * 5) % 9); x < x1; x += 10) out += tint(ellipse(x, y, 2.6, 1.8, 8), '#e4e0d6', seed + x * y, 0.8);
		for (let y = y0 + 1; y < y1; y += 5) for (let x = x0 + ((y * 11) % 7); x < x1; x += 7) dot(s, x, y, 0.5);
		for (let y = y0 + 10; y < y1; y += 22) draw(s, [[x0, y], [x0 + 18, y + 4], [x0 + 30, y - 2], [x0 + 52, y + 5], [x0 + 70, y], [x0 + 96, y + 6], [x1, y + 2]], 0.55);
	}
	if (skin === 'tartan') {
		for (let x = x0 - 6; x < x1; x += 22) out += tint(band(x, y0 - 4, x + 8, y1 + 4), '#3f6e57', seed + x, 0.55);
		for (let y = y0 - 6; y < y1; y += 22) out += tint(band(x0 - 4, y, x1 + 4, y + 8), '#3f6e57', seed + y * 3, 0.55);
		for (let x = x0 + 9; x < x1; x += 22) out += `<path stroke="${YELLOW}" stroke-width="1.3" d="M${x} ${y0 - 4}V${y1 + 4}"/>`;
		for (let y = y0 + 9; y < y1; y += 22) out += `<path stroke="${YELLOW}" stroke-width="1.3" d="M${x0 - 4} ${y}H${x1 + 4}"/>`;
		for (let x = x0 - 3; x < x1; x += 22) draw(s, [[x, y0 - 4], [x + 0.3, y1 + 4]], 0.4);
		for (let y = y0 - 3; y < y1; y += 22) draw(s, [[x0 - 4, y], [x1 + 4, y + 0.3]], 0.4);
	}
	return `${out}<path class="oa" d="${s.ink}"/>`;
}

/** The pattern, cut to the shapes. */
function clipped(shapes: P[][], inner: string): string {
	const id = `st-cl${clips++}`;
	return `<clipPath id="${id}"><path d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
}

// The chameleon, 88 x 60 frames, facing left with its feet on y 56.
const body: P[] = [
	[5, 30], [8, 25], [14, 18], [22, 9], [30, 15], [34, 18], [42, 14], [52, 12], [62, 14], [70, 20], [75, 27],
	[72, 33], [64, 39], [52, 42], [40, 42], [30, 40], [20, 38], [12, 36], [6, 33],
];
const front: P[] = [[25, 38], [33, 39], [31, 48], [35, 55], [21, 56], [25, 49]];
const back: P[] = [[55, 40], [63, 38], [64, 47], [68, 55], [54, 56], [58, 47]];

function tail(): P[] {
	const [cx, cy] = [73, 42];
	const outer: P[] = [];
	const inner: P[] = [];
	for (let i = 0; i <= 40; i++) {
		const t = i / 40;
		const a = ((-90 + 470 * t) * Math.PI) / 180;
		const r = 11.5 - 8.5 * t;
		const w = 3.4 - 2.3 * t;
		outer.push([cx + Math.cos(a) * (r + w), cy + Math.sin(a) * (r + w)]);
		inner.push([cx + Math.cos(a) * (r - w), cy + Math.sin(a) * (r - w)]);
	}
	return [[70, 22], ...outer, ...inner.reverse(), [70, 31]];
}

function chameleon(): string {
	const s = sheet(7301);
	let marks = '';
	SKINS.forEach((skin, k) => {
		const dx = k * 88;
		const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + dx, y]);
		const shapes = [body, tail(), front, back].map(at);
		marks += clipped(shapes, pattern(skin, dx, 0, dx + 88, 60, 7400 + k * 17));
		marks += onAccent(s, () => {
			for (const shape of shapes) loop(s, shape, 1.5);
			draw(s, at([[24, 31], [36, 29], [50, 30], [64, 28]]), 0.6);
			for (let x = 38; x < 68; x += 6) draw(s, at([[x, 15 - (x > 50 ? 1 : 0)], [x + 2, 11], [x + 4, 14]]), 0.6);
			draw(s, at([[5, 31], [12, 33], [16, 32]]), 0.9);
			dot(s, dx + 8, 27, 0.6);
			for (const foot of [[21, 56], [54, 56]] as const) draw(s, at([[foot[0], foot[1]], [foot[0] - 3, foot[1] + 1.5]]), 0.9);
		});
		marks += `<circle cx="${dx + 17}" cy="24" r="2.6" fill="#fbf6ea"/>`;
		marks += onAccent(s, () => {
			loop(s, ellipse(dx + 17, 24, 5.6, 5.6, 18), 1.2);
			loop(s, ellipse(dx + 17, 24, 2.6, 2.6, 10), 0.7);
			dot(s, dx + 16, 24, 1.1);
		});
	});
	return finish(s, '0 0 352 60', [], marks);
}

function sandHeap(): P[] {
	return Array.from({ length: 36 }, (_, i) => {
		const a = (i / 36) * Math.PI * 2;
		const r = 1 + Math.sin(a * 5) * 0.05;
		return [66 + Math.cos(a) * 50 * r, 168 + Math.sin(a) * 29 * r] as P;
	});
}

function leafShape(): P[] {
	const top: P[] = [];
	const bottom: P[] = [];
	for (let i = 0; i <= 20; i++) {
		const t = i / 20;
		const x = 124 + t * 100;
		const w = Math.sin(Math.PI * t) ** 0.8 * 31;
		top.push([x, 168 - w - (t - 0.5) * 4]);
		bottom.unshift([x, 168 + w - (t - 0.5) * 4]);
	}
	return [...top, [228, 164], ...bottom];
}

const rockTop: P[] = [[20, 222], [34, 210], [62, 208], [90, 211], [112, 220], [116, 240], [108, 260], [80, 266], [44, 265], [20, 256], [14, 238]];
const rockSide: P[] = [[14, 238], [20, 256], [44, 265], [80, 266], [108, 260], [116, 240], [117, 248], [110, 268], [80, 274], [42, 273], [18, 264], [13, 246]];
const rug: P[] = [[130, 212], [218, 212], [219, 268], [129, 268]];

function tank(): string {
	const s = sheet(7101);
	let marks = '';

	// The lid's mesh, the glass and the floor's back edge.
	loop(s, roundRect(2, 4, 238, 15, 3), 1.6);
	for (let x = 8; x < 236; x += 6) draw(s, [[x, 6], [x + 0.3, 13]], 0.45);
	loop(s, roundRect(4, 15, 236, 286, 4), 1.9);
	draw(s, [[4, 278], [236, 278.5]], 1.4);
	shade(s, [[6, 279], [234, 279], [234, 285], [6, 285]], -0.9, 1.7);
	draw(s, [[12, 18], [12.4, 126]], 0.5);
	draw(s, [[228, 18], [227.6, 126]], 0.5);
	draw(s, [[12, 126], [66, 125], [120, 127], [180, 125], [228, 126]], 1.1);
	draw(s, [[12, 126], [5, 276]], 0.5);
	draw(s, [[228, 126], [235, 276]], 0.5);
	for (const [x, y] of [[20, 30], [30, 26]] as const) draw(s, [[x, y], [x - 8, y + 26]], 0.6);

	// The lamp hanging in the top right corner.
	const lamp = [...arc(196, 34, 18, 16, 180, 360, 12)];
	loop(s, [...lamp, [214, 34], [178, 34]], 1.5);
	draw(s, [[196, 18], [196, 15]], 1.3);
	const bulb = ellipse(196, 41, 6, 5, 14);
	dab(s, bulb, YELLOW);
	marks += onAccent(s, () => loop(s, bulb, 1));
	for (const a of [60, 90, 120]) {
		const r = (a * Math.PI) / 180;
		draw(s, [[196 + Math.cos(r) * 10, 41 + Math.sin(r) * 10], [196 + Math.cos(r) * 15, 41 + Math.sin(r) * 15]], 0.7);
	}

	// A branch from the floor to the far wall, with three leaves.
	const branch: P[] = [[14, 122], [60, 98], [110, 82], [160, 66], [222, 52], [224, 58], [162, 73], [112, 89], [62, 105], [20, 126]];
	loop(s, branch, 1.4);
	shade(s, branch, 0.4, 2.2);
	draw(s, [[110, 84], [118, 68], [126, 62]], 1);
	draw(s, [[170, 68], [178, 80], [186, 84]], 1);
	for (const [x, y, lean] of [[126, 60, -1], [188, 86, 1], [60, 100, -1]] as const) {
		const leaf: P[] = [[x, y], [x + 7 * lean, y - 6], [x + 15 * lean, y - 3], [x + 8 * lean, y + 3]];
		dab(s, leaf, GREEN);
		marks += onAccent(s, () => loop(s, leaf, 1));
	}

	// A fern in the back left corner.
	for (const [lean, reach] of [[-1, 30], [0.2, 40], [1, 34]] as const) {
		const stem: P[] = Array.from({ length: 8 }, (_, i): P => [22 + lean * i * 2.2 + i * 0.6, 126 - i * (reach / 8)]);
		draw(s, stem, 0.9);
		for (const [x, y] of stem.slice(2)) {
			const frond: P[] = [[x, y], [x - 5, y - 2], [x - 2, y + 1]];
			const frond2: P[] = [[x, y], [x + 5, y - 2], [x + 2, y + 1]];
			dab(s, frond, GREEN);
			dab(s, frond2, GREEN);
			marks += onAccent(s, () => draw(s, [[x - 5, y - 2], [x, y], [x + 5, y - 2]], 0.6));
		}
	}

	// Pebbles in the gaps between the patches.
	for (const [x, y] of [[120, 140], [118, 200], [122, 230], [70, 203], [180, 204], [10, 200], [230, 236], [8, 150], [232, 160], [120, 272]] as const) loop(s, ellipse(x, y, 2.2, 1.5, 8), 0.7);

	// The four patches: a sand heap, a leaf, a flat rock and a tartan rug someone left there.
	const sand = sandHeap();
	const leaf = leafShape();
	marks += clipped([sand], pattern('sand', 14, 136, 118, 200, 7201));
	marks += clipped([leaf], pattern('leaf', 120, 134, 228, 202, 7211));
	marks += clipped([rockSide], tint(band(10, 236, 120, 276), '#9f998e', 7220, 1));
	marks += clipped([rockTop], pattern('rock', 12, 206, 118, 268, 7221));
	marks += clipped([rug], pattern('tartan', 128, 210, 220, 270, 7231));
	marks += onAccent(s, () => {
		loop(s, sand, 1.3);
		loop(s, leaf, 1.4);
		draw(s, [[126, 170], [176, 168], [224, 165]], 1.1);
		for (let x = 140; x < 214; x += 14) {
			draw(s, [[x, 169], [x + 10, 154 + Math.abs(x - 176) * 0.15]], 0.7);
			draw(s, [[x, 169], [x + 10, 182 - Math.abs(x - 176) * 0.15]], 0.7);
		}
		loop(s, rockTop, 1.4);
		loop(s, rockSide, 1.3);
		shade(s, rockSide, -0.9, 2);
		loop(s, rug, 1.4);
	});
	for (const x of [128, 220]) for (let y = 215; y < 268; y += 5) draw(s, [[x, y], [x + (x < 170 ? -5 : 5), y + 1]], 0.7);
	return finish(s, '0 0 240 300', [], marks);
}

write('st-chameleon-tank', tank());
write('st-chameleon', chameleon());
