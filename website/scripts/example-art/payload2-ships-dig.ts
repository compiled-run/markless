// The dig for The payload "the page arrives with its values in it": a cut-away slab of blocky ground with a shaft down its middle, the shaft's blocks as one sheet, a pickaxe and a gold nugget.
// Run from website/: node --experimental-strip-types scripts/example-art/payload2-ships-dig.ts
import { dab, dot, draw, loop, shade, sheet, write, YELLOW } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, GREEN, onAccent } from './computed-chain-kit.ts';

const DIRT = '#c9a27a';
const STONE = '#c3c9d6';
const WOOD = '#d9b48a';
const IRON = '#aeb6c4';

// The scene is 280 x 332: sky to y 60, six rows of 40, bedrock from y 300. The middle column, from x 120 to 160, ends in gold.
const B = 40;
const SKY = 60;
const ROWS = ['grass', 'dirt', 'dirt', 'stone', 'stone', 'stone'] as const;

// One block's face at (x, y), with the marks of its kind.
function block(s: Sheet, x: number, y: number, kind: 'grass' | 'dirt' | 'stone' | 'gold'): string {
	const at = (dx: number, dy: number): P => [x + dx * 2, y + dy * 2];
	const face = box(x + 1, y + 1, x + B - 1, y + B - 1);
	return onAccent(s, () => {
		dab(s, face, kind === 'grass' || kind === 'dirt' ? DIRT : STONE);
		if (kind === 'grass') {
			dab(s, box(x + 1, y + 1, x + B - 1, y + 10), GREEN);
			draw(s, [at(0.5, 5), at(4, 6.5), at(7, 5.2), at(11, 7), at(15, 5.4), at(19.5, 6.2)], 1.3);
			for (const t of [2.5, 7.5, 12.5, 16.5]) draw(s, [at(t, 0.6), at(t + 0.7, -2.6), at(t + 1.5, 0.6)], 1.1);
		}
		if (kind === 'grass' || kind === 'dirt') {
			for (const [dx, dy] of [[5, 11], [13, 9.5], [9, 15], [16, 16], [3.5, 17]]) if (kind === 'dirt' || dy > 9) dot(s, ...at(dx!, dy!), 1);
		}
		if (kind === 'stone' || kind === 'gold') {
			draw(s, [at(3, 6), at(7, 5), at(9, 7.5)], 1);
			draw(s, [at(11.5, 14.5), at(15, 13.4), at(16.5, 15.6)], 1);
			shade(s, box(x + 24, y + 4, x + 37, y + 13), -0.9, 2.2);
		}
		if (kind === 'gold') {
			for (const [dx, dy, r] of [[6.5, 13, 3.8], [13.5, 6.5, 3.2], [15, 15, 2.6], [5, 5.5, 2]]) {
				const nugget = ellipse(x + dx! * 2, y + dy! * 2, r! * 2, r! * 1.6, 10);
				dab(s, nugget, YELLOW);
				loop(s, nugget, 1.1);
			}
		}
		loop(s, face, 1.6);
	});
}

// The slab: every block, the middle column ending in gold, and bedrock under all of it.
function ground(): string {
	const s = sheet(8801);
	let marks = '';
	const paper: P[][] = [];
	for (let r = 0; r < ROWS.length; r++)
		for (let c = 0; c < 7; c++) {
			const y = SKY + r * B;
			marks += block(s, c * B, y, c === 3 && r === ROWS.length - 1 ? 'gold' : ROWS[r]!);
			paper.push(box(c * B, y, c * B + B, y + B));
		}
	// Bedrock: rough dark lumps the whole width.
	const bed = box(0, 300, 280, 330);
	marks += onAccent(s, () => {
		dab(s, bed, '#8a8f99');
		for (let c = 0; c < 7; c++) loop(s, [[c * B + 2, 302], [c * B + 38, 301], [c * B + 38.6, 328], [c * B + 1.4, 329]], 1.6);
		shade(s, bed, -0.9, 2);
	});
	return finish(s, '0 -6 280 338', [...paper, bed], marks);
}

// The dug-out middle column, 40 x 240: dark, with the old block lines still faintly there and a rough rim.
function hole(): string {
	const s = sheet(8831);
	const cut = box(1, 0, 39, 240);
	for (let r = 1; r < ROWS.length; r++) draw(s, [[2, r * B], [38, r * B + 0.6]], 0.7);
	for (let r = 0; r < ROWS.length; r++) {
		draw(s, [[1.2, r * B + 3], [1.8, r * B + 20], [1, r * B + 37]], 1.4);
		draw(s, [[38.8, r * B + 4], [38.2, r * B + 21], [39, r * B + 38]], 1.4);
	}
	shade(s, cut, -0.9, 2.6);
	// A hole stays dark in both themes.
	return finish(s, '0 0 40 240', [], '', [cut]).replace('</svg>', '<style>@media(prefers-color-scheme:dark){.d{opacity:.85}}</style></svg>');
}

// The pickaxe resting point-down: the grip at the top right, the head a crescent across the bottom left, its lower point at (40, 57).
function pickaxe(): string {
	const s = sheet(8871);
	const grip: P = [55, 5];
	const eye: P = [23, 37];
	const len = Math.hypot(eye[0] - grip[0], eye[1] - grip[1]);
	const along: P = [(eye[0] - grip[0]) / len, (eye[1] - grip[1]) / len];
	const across: P = [-along[1], along[0]];
	const side = (p: P, w: number, k = 1): P => [p[0] + across[0] * w * k, p[1] + across[1] * w * k];
	const tip: P = [eye[0] + along[0] * 4, eye[1] + along[1] * 4];
	const handle: P[] = [side(grip, 3), side(tip, 2.6), side(tip, -2.6), side(grip, -3)];
	const centre = (t: number): P => [eye[0] - across[0] * 24 * t - along[0] * 7 * (1 - t * t), eye[1] - across[1] * 24 * t - along[1] * 7 * (1 - t * t)];
	const ts = Array.from({ length: 17 }, (_, i) => -1 + i / 8);
	const width = (t: number) => 4.4 * (1 - t * t) + 0.4;
	const outer = ts.map((t): P => { const c = centre(t); return [c[0] - along[0] * width(t), c[1] - along[1] * width(t)]; });
	const inner = ts.map((t): P => { const c = centre(t); return [c[0] + along[0] * width(t), c[1] + along[1] * width(t)]; }).reverse();
	const head = [...outer, ...inner];
	const marks = onAccent(s, () => {
		dab(s, handle, WOOD);
		loop(s, handle, 1.5);
		draw(s, [side([42, 20], 0.8), side([33, 30], 0.8)], 0.8);
		for (const k of [0, 3.4]) draw(s, [side([grip[0] + along[0] * (6 + k), grip[1] + along[1] * (6 + k)], 3.2), side([grip[0] + along[0] * (6 + k), grip[1] + along[1] * (6 + k)], -3.2)], 1);
		dab(s, head, IRON);
		loop(s, head, 1.6);
		shade(s, [...outer.slice(8), ...inner.slice(0, 9)], -0.9, 1.8);
	});
	return finish(s, '0 0 62 62', [handle, head], marks);
}

// A gold nugget the size of a plum.
function nugget(): string {
	const s = sheet(8891);
	const lump: P[] = ([[1.4, 7.4], [2.6, 3.4], [6, 1.4], [9.4, 2], [12.6, 4.6], [12.2, 8.4], [8.4, 9.8], [4, 9.6]] as P[]).map(([x, y]) => [x * 2, y * 2] as P);
	const marks = onAccent(s, () => {
		dab(s, lump, YELLOW);
		loop(s, lump, 1.4);
		draw(s, [[9, 9.4], [12.6, 7.2]], 1);
		shade(s, [[16, 18.8], [24, 16], [24.8, 10], [19.2, 13.2]], -0.9, 1.8);
	});
	return finish(s, '0 0 28 22', [lump], marks);
}

write('payload2-dig-ground', ground());
write('payload2-dig-hole', hole());
write('payload2-dig-pickaxe', pickaxe());
write('payload2-dig-nugget', nugget());
