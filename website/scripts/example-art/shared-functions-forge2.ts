// Forge, second build: the sword in five textures (bare first), the four texture swatches, and the forge wall behind it.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-functions-forge2.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, frames, part } from './shared-app-kit.ts';
import { finish } from './shared-kit.ts';

const TEXTURES = ['plain', 'scales', 'crystal', 'braid', 'grain'] as const;
type Texture = (typeof TEXTURES)[number];
const COLOUR: Record<Exclude<Texture, 'plain'>, string> = { scales: GREEN, crystal: '#bfe3f2', braid: PINK, grain: '#d9a86a' };
const PLAIN: Record<string, string> = { gem: RED, grip: '#b98a5e', guard: YELLOW, blade: '#c9ccd1' };

// The pattern of one texture across the box, to be clipped to a part's shape.
function pattern(s: Sheet, texture: Texture, x0: number, y0: number, x1: number, y1: number) {
	if (texture === 'scales') {
		for (let y = y0, row = 0; y < y1 + 4; y += 4, row++)
			for (let x = x0 - (row % 2) * 2.5; x < x1 + 5; x += 5) draw(s, arc(x, y, 2.5, 2.5, 0, 180, 6), 0.45);
	} else if (texture === 'crystal') {
		for (let x = x0 - 20; x < x1; x += 9) draw(s, [[x, y1], [x + 12, y0]], 0.5);
		for (let x = x0 - 10; x < x1 + 10; x += 13) draw(s, [[x, y0], [x + 9, y1]], 0.45);
	} else if (texture === 'braid') {
		for (let x = x0 - 20; x < x1 + 20; x += 4) {
			draw(s, [[x, y0], [x + (y1 - y0) * 0.6, y1]], 0.45);
			draw(s, [[x + 2, y1], [x + 2 + (y1 - y0) * 0.6, y0]], 0.3);
		}
	} else if (texture === 'grain') {
		for (let y = y0 + 2; y < y1; y += 3.2) {
			const wave: P[] = [];
			for (let x = x0 - 2; x <= x1 + 2; x += 3) wave.push([x, y + Math.sin((x + y * 3) / 7) * 0.9]);
			draw(s, wave, 0.45);
		}
	}
}

interface Piece {
	name: string;
	shape: (y: number) => P[];
	box: [number, number, number, number];
}

const PIECES: Piece[] = [
	{ name: 'gem', shape: (y) => ellipse(9, y + 30, 7, 7, 18), box: [2, 22, 16, 38] },
	{ name: 'grip', shape: (y) => roundRect(17, y + 25, 53, y + 35, 2), box: [17, 25, 53, 35] },
	{ name: 'guard', shape: (y) => roundRect(53, y + 11, 64, y + 49, 2.5), box: [53, 11, 64, 49] },
	{ name: 'blade', shape: (y) => [[64, y + 22], [172, y + 22], [188, y + 30], [172, y + 38], [64, y + 38]], box: [64, 22, 188, 38] },
];

// The sword, 190 x 60 a row, one row per texture.
{
	const s = sheet(51001);
	let defs = '';
	let marks = '';
	TEXTURES.forEach((texture, row) => {
		const y = row * 60;
		for (const piece of PIECES) {
			const shape = piece.shape(y);
			const id = `c${row}${piece.name}`;
			defs += `<clipPath id="${id}"><path d="${pathOf(shape, true)}"/></clipPath>`;
			const fill = texture === 'plain' ? PLAIN[piece.name] : COLOUR[texture];
			marks += part(s, () => dab(s, shape, fill ?? YELLOW));
			const [x0, y0, x1, y1] = piece.box;
			const inner = part(s, () => pattern(s, texture, x0, y + y0, x1, y + y1));
			marks += `<g clip-path="url(#${id})">${inner}</g>`;
			marks += part(s, () => {
				loop(s, shape, 1.3);
				if (piece.name === 'blade') draw(s, [[66, y + 30], [178, y + 30]], 0.6);
				if (piece.name === 'gem') draw(s, arc(7, y + 28, 3, 3, 200, 260, 3), 0.7);
			});
		}
	});
	write('shared-forge-sword', finish(s, '0 0 190 300', [], `<defs>${defs}</defs>${marks}`));
}

// Four swatches, 24 x 24: each texture on its own tile.
{
	const s = sheet(51101);
	let defs = '';
	let marks = '';
	TEXTURES.slice(1).forEach((texture, i) => {
		const x = i * 24;
		const tile = roundRect(x + 1.5, 1.5, x + 22.5, 22.5, 3);
		defs += `<clipPath id="w${i}"><path d="${pathOf(tile, true)}"/></clipPath>`;
		marks += part(s, () => dab(s, tile, texture === 'plain' ? PLAIN.blade : COLOUR[texture]));
		marks += `<g clip-path="url(#w${i})">${part(s, () => pattern(s, texture, x, 0, x + 24, 24))}</g>`;
		marks += part(s, () => loop(s, tile, 1.2));
	});
	write('shared-forge-swatches', finish(s, '0 0 96 24', [], `<defs>${defs}</defs>${marks}`));
}

const turn = (pts: P[], cx: number, cy: number, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
};

// The two actions, 24 x 24 like a swatch: a pair of dice, one for the part and one for the texture, then a back arrow on a tile of the same paper.
{
	const s = sheet(51401);
	let marks = '';
	// A loose wash spills past shapes this small, so each fill is exact and sits just inside its outline.
	const flat = (s: Sheet, poly: P[], colour: string) => {
		const [mx, my] = [poly.reduce((sum, [x]) => sum + x, 0) / poly.length, poly.reduce((sum, [, y]) => sum + y, 0) / poly.length];
		const inset = poly.map(([x, y]) => [mx + (x - mx) * 0.93, my + (y - my) * 0.93] as P);
		s.wash += `<path fill="${colour}" d="${pathOf(inset, true)}"/>`;
	};
	const die = (cx: number, cy: number, h: number, deg: number, pips: P[]) => {
		const face = turn(roundRect(cx - h, cy - h, cx + h, cy + h, h * 0.3), cx, cy, deg);
		const side = face.map(([x, y]) => [x + 1.6, y + 1.4] as P);
		marks += part(s, () => {
			flat(s, side, '#d6ccb4');
			loop(s, side, 1.1);
		});
		marks += part(s, () => {
			flat(s, face, '#f6f0e1');
			loop(s, face, 1.2);
			for (const [x, y] of turn(pips.map(([px, py]) => [cx + px * h, cy + py * h]), cx, cy, deg)) dot(s, x, y, 0.85);
		});
	};
	die(15.4, 7.6, 4.4, 24, [[-0.5, -0.5], [0, 0], [0.5, 0.5]]);
	die(8, 14.6, 5.4, -12, [[-0.5, -0.5], [0.5, -0.5], [0, 0], [-0.5, 0.5], [0.5, 0.5]]);

	const tile = roundRect(27, 3, 45, 21, 3);
	const [cx, cy, r] = [36.5, 12.8, 4.2];
	const curl = arc(cx, cy, r, r * 0.95, 50, -180, 14);
	const [tx, ty] = curl[curl.length - 1] as P;
	marks += part(s, () => {
		flat(s, tile, '#f6f0e1');
		loop(s, tile, 1.2);
		draw(s, curl, 1.1);
		draw(s, [[tx - 2.4, ty - 1.4], [tx, ty + 1.4], [tx + 2.4, ty - 1.2]], 1.1);
	});
	write('shared-forge-actions', finish(s, '0 0 48 24', [], marks));
}

// The forge, 190 x 150: a stone wall with two hooks for the sword hung at a slant.
{
	const s = sheet(51201);
	for (let y = 8, row = 0; y < 142; y += 12, row++) {
		draw(s, [[2, y], [188, y + 0.4]], 0.35);
		for (let x = row % 2 ? 14 : 2; x < 188; x += 24) draw(s, [[x, y], [x + 0.3, Math.min(y + 12, 142)]], 0.35);
	}
	draw(s, [[0, 146], [190, 146.4]], 1.2);
	let marks = '';
	for (const [x, y] of [[41, 103], [131, 71]] as P[]) {
		marks += part(s, () => {
			const plate = roundRect(x - 5, y + 2, x + 5, y + 10, 1.5);
			dab(s, plate, '#8a8f9c');
			loop(s, plate, 1);
			draw(s, [[x, y + 2], [x, y - 3], [x + 3, y - 5]], 1.6);
		});
	}
	write('shared-functions-forge2-wall', finish(s, '0 0 190 150', [], marks));
}

// The nameplate, five 60 x 24 frames, one wood or metal per rarity: stone, green, blue, lilac, gold.
// The nameplate stretches to fit its word, so its sheet ignores its own aspect.
write(
	'shared-forge-plate',
	frames(51301, 60, 24, 5, (s, x, i) =>
		part(s, () => {
			const plate = roundRect(x + 2, 4, x + 58, 22, 3);
			dab(s, plate, ['#e6e1d6', '#b5dba5', '#b9d6ee', '#dcc6e8', '#ffe27a'][i] ?? '#e6e1d6');
			loop(s, plate, 1.2);
			for (const nx of [x + 7, x + 53]) {
				loop(s, ellipse(nx, 13, 1.3, 1.3, 8), 0.8);
				draw(s, [[nx, 4], [x + 30, 0.5]], 0.6);
			}
		}),
	).replace('<svg ', '<svg preserveAspectRatio="none" '),
);
