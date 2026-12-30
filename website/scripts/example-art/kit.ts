// Pen helpers for the docs examples' drawings; each sibling file writes SVGs into public/examples/ink.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { hatch, line, outline, pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { INK_PALETTES, INK_PATH } from '../../components/docs/code/ink-paths.ts';
import { parse } from '../../../packages/compiler/node_modules/yuku-css/dist/index.js';
import { ellipse, jitter } from '../../components/figures/ink/desk.ts';

const OUT = new URL('../../public/examples/ink/', import.meta.url);
export const YELLOW = '#ffd84d';
export const PINK = '#f7a8c4';

export const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 16): P[] =>
	Array.from({ length: steps + 1 }, (_, i) => {
		const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
		return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as P;
	});

export interface Sheet {
	ink: string;
	hatch: string;
	wash: string;
	seed: number;
}

export const sheet = (seed: number): Sheet => ({ ink: '', hatch: '', wash: '', seed });
export const pen = (s: Sheet, w = 1.5) => ({ w, seed: s.seed++, over: 1 });
export const draw = (s: Sheet, points: P[], w?: number) => void (s.ink += line(points, pen(s, w)));
export const loop = (s: Sheet, points: P[], w?: number) => void (s.ink += outline(jitter(points, s.seed++, 0.7), { ...pen(s, w), heavy: 0.8 }));
export const dot = (s: Sheet, x: number, y: number, r = 1.5) => void (s.ink += pathOf(jitter(ellipse(x, y, r, r * 1.15, 10), s.seed++, 0.25), true));
export const shade = (s: Sheet, poly: P[], angle = -0.9, gap = 2.6) => void (s.hatch += hatch(poly, angle, gap, s.seed++, { cluster: 4, skip: 0.15 }));
export const dab = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" opacity=".85" d="${wash(poly, s.seed++, 1.5, 2.5)}"/>`);

const INK = { light: '#2d2a24', dark: '#ebe2cc' };
const inkStyle = (ink: string) => `.i{fill:${ink}}.h{fill:none;stroke:${ink};stroke-width:.7;stroke-linecap:round;opacity:.75}`;
// An image reads prefers-color-scheme from the system, and WebKit ignores the page's theme, so the site swaps in a fixed palette when the two differ.
const PALETTES = {
	system: `<style>${inkStyle(INK.light)}@media(prefers-color-scheme:dark){.i{fill:${INK.dark}}.h{stroke:${INK.dark}}}</style>`,
	light: `<style>${inkStyle(INK.light)}</style>`,
	dark: `<style>${inkStyle(INK.dark)}</style>`,
};

export function svg(s: Sheet, box = '0 0 120 120'): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">` +
		PALETTES.system +
		`${s.wash}<path class="h" d="${s.hatch}"/><path class="i" d="${s.ink}"/></svg>`
	);
}

export interface Guy {
	seed: number;
	/** Head half-width and half-height. */
	head?: [number, number];
	hair: 'messy' | 'quiff' | 'flat' | 'bald' | 'curly' | 'long' | 'wisps' | 'sides';
	eyes?: 'dots' | 'wide' | 'lids' | 'angry' | 'big';
	mouth?: 'smile' | 'grin' | 'flat' | 'frown' | 'smirk' | 'wobble';
	beard?: 'full' | 'long';
	ears?: 'round' | 'pointy' | 'bat';
	glasses?: boolean;
	hat?: 'wizard';
	antenna?: boolean;
	/** White hair and beard: outline only, no hatching. */
	grey?: boolean;
	bust?: boolean;
	wrinkles?: boolean;
	top?: 'crew' | 'blazer' | 'tee' | 'robe' | 'hoodie' | 'bare';
	accent?: [colour: string, where: 'chest' | 'shoulder' | 'hat' | 'cheek'];
}

export function guy(g: Guy): string {
	const s = sheet(g.seed);
	const [rx, ry] = g.head ?? [21, 25];
	const cx = 60;
	const cy = 50;
	const chin = cy + ry;

	if (g.accent) {
		const [colour, where] = g.accent;
		if (where === 'chest') dab(s, ellipse(cx, 104, 13, 8, 12), colour);
		if (where === 'shoulder') dab(s, [[78, 92], [100, 100], [98, 110], [80, 100]], colour);
		if (where === 'hat') dab(s, [[40, 22], [80, 20], [82, 28], [38, 30]], colour);
		if (where === 'cheek') dab(s, ellipse(cx + rx * 0.5, cy + 8, 5, 4, 10), colour);
	}

	if (g.top !== 'bare') {
		const wide = g.top === 'robe' ? 46 : 40;
		draw(s, [[cx - wide, 119], [cx - wide + 6, 100], [cx - 12, 90], [cx - 7, chin - 3]]);
		draw(s, [[cx + wide, 119], [cx + wide - 6, 100], [cx + 12, 90], [cx + 7, chin - 3]]);
		shade(s, [[cx - 8, chin - 2], [cx + 8, chin - 2], [cx + 12, 92], [cx - 12, 92]]);
		if (g.top === 'crew' || g.top === 'tee') draw(s, arc(cx, 90, 12, 5, 10, 170), 1.1);
		if (g.top === 'blazer') {
			draw(s, [[cx - 12, 90], [cx - 3, 108], [cx - 16, 119]], 1.2);
			draw(s, [[cx + 12, 90], [cx + 3, 108], [cx + 16, 119]], 1.2);
		}
		if (g.top === 'hoodie') {
			draw(s, arc(cx, 92, 17, 9, 0, 180), 1.2);
			draw(s, [[cx - 5, 100], [cx - 6, 114]], 0.9);
			draw(s, [[cx + 5, 100], [cx + 6, 114]], 0.9);
		}
		if (g.top === 'robe') draw(s, [[cx - 10, 92], [cx, 118], [cx + 10, 92]], 1.1);
		shade(s, [[cx + 14, 96], [cx + 38, 104], [cx + 40, 119], [cx + 16, 119]], -0.9, 3.2);
	} else {
		draw(s, [[cx - 26, 119], [cx - 20, 100], [cx - 6, 92], [cx - 4, chin - 3]]);
		draw(s, [[cx + 26, 119], [cx + 20, 100], [cx + 6, 92], [cx + 4, chin - 3]]);
		draw(s, [[cx - 8, 104], [cx, 106], [cx + 8, 104]], 0.8);
	}

	const ear = g.ears ?? 'round';
	for (const side of [-1, 1]) {
		const ex = cx + side * (rx - 1);
		if (ear === 'round') draw(s, arc(ex, cy + 2, 5, 7, side < 0 ? 80 : -80, side < 0 ? 280 : 100).map(([x, y]) => [x + side * 2, y] as P), 1.2);
		if (ear === 'pointy') draw(s, [[ex, cy - 4], [ex + side * 16, cy - 16], [ex + side * 3, cy + 8]], 1.3);
		if (ear === 'bat') draw(s, [[ex, cy - 2], [ex + side * 20, cy - 6], [ex + side * 14, cy + 6], [ex + side * 2, cy + 10]], 1.3);
	}

	loop(s, ellipse(cx, cy, rx, ry, 36), 1.6);
	if (!g.grey) shade(s, arc(cx, cy, rx, ry, 20, 110, 10).concat([[cx + 4, chin - 6], [cx + rx - 5, cy + 4]]), -0.9, 2.8);

	const ey = cy - 3;
	const ex = rx * 0.42;
	const eyes = g.eyes ?? 'dots';
	for (const side of [-1, 1]) {
		const x = cx + side * ex;
		if (eyes === 'dots') dot(s, x, ey);
		if (eyes === 'wide') {
			loop(s, ellipse(x, ey, 4.2, 5, 14), 0.9);
			dot(s, x + 0.6, ey + 0.6, 1.3);
		}
		if (eyes === 'big') {
			loop(s, ellipse(x, ey - 1, 8, 8.5, 20), 1.2);
			dot(s, x + side * -1.5, ey, 1.8);
		}
		if (eyes === 'lids') {
			draw(s, [[x - 4, ey - 1], [x + 4, ey - 1]], 1.1);
			dot(s, x, ey + 0.8, 1.1);
		}
		if (eyes === 'angry') {
			draw(s, [[x - side * 5, ey - 6], [x + side * 3, ey - 3]], 1.6);
			dot(s, x, ey);
		}
		if (eyes === 'dots' || eyes === 'wide') draw(s, arc(x, ey - 7, 4.5, 2, 200, 340, 6), 0.9);
	}
	if (g.glasses) {
		loop(s, ellipse(cx - ex, ey, 7, 6.5, 18), 1.1);
		loop(s, ellipse(cx + ex, ey, 7, 6.5, 18), 1.1);
		draw(s, [[cx - ex + 7, ey - 1], [cx + ex - 7, ey - 1]], 1);
	}

	draw(s, [[cx - 1, ey + 3], [cx - 3.5, ey + 11], [cx + 1.5, ey + 11.5]], 1.2);

	const my = cy + ry * 0.58;
	const mouth = g.mouth ?? 'smile';
	if (mouth === 'smile') draw(s, arc(cx, my - 4, 8, 5, 20, 160, 8), 1.3);
	if (mouth === 'grin') {
		draw(s, arc(cx, my - 5, 9, 7, 10, 170, 10), 1.3);
		draw(s, [[cx - 8.5, my - 3.5], [cx + 8.5, my - 3.5]], 0.9);
	}
	if (mouth === 'flat') draw(s, [[cx - 6, my], [cx + 6, my]], 1.3);
	if (mouth === 'frown') draw(s, arc(cx, my + 4, 7, 4, 200, 340, 8), 1.4);
	if (mouth === 'smirk') draw(s, [[cx - 6, my], [cx + 2, my + 1], [cx + 8, my - 3]], 1.3);
	if (mouth === 'wobble') draw(s, [[cx - 7, my], [cx - 3.5, my - 2], [cx, my], [cx + 3.5, my - 2], [cx + 7, my]], 1.2);

	if (g.beard) {
		const drop = g.beard === 'long' ? (g.bust ? 16 : 34) : 9;
		const edge = arc(cx, cy + 4, rx + 1, ry + drop, 12, 168, 14);
		draw(s, edge, 1.3);
		const lip: P[] = [[cx + rx - 1, cy + 8], [cx + 10, my + 4], [cx - 10, my + 4], [cx - rx + 1, cy + 8]];
		draw(s, [[cx - 9, my - 7], [cx, my - 9], [cx + 9, my - 7]], 1.2);
		if (!g.grey) shade(s, edge.concat(lip), 1.35, 2.2);
	}

	const topY = cy - ry;
	if (g.hair === 'messy')
		for (let i = -3; i <= 3; i++) draw(s, [[cx + i * 6, topY + 7 - Math.abs(i)], [cx + i * 7.5 - 2, topY - 6 + Math.abs(i) * 2], [cx + i * 9 + 3, topY - 3 + Math.abs(i) * 2]], 1.2);
	if (g.hair === 'quiff' || g.hair === 'flat') {
		const lift = g.hair === 'quiff' ? 9 : 4;
		const crown = arc(cx, cy, rx + 2.5, ry + lift, 186, 354, 16).map(([x, y], i) => [x + (g.hair === 'quiff' ? i * 0.35 : 0), y] as P);
		const fringe: P[] = g.hair === 'quiff' ? [[cx + rx, cy - 9], [cx + 6, cy - 17], [cx - 8, cy - 13], [cx - rx, cy - 8]] : [[cx + rx, cy - 8], [cx + 6, cy - 15], [cx - 7, cy - 15], [cx - rx, cy - 8]];
		draw(s, crown, 1.5);
		draw(s, fringe, 1.2);
		shade(s, crown.concat(fringe), g.hair === 'quiff' ? 0.5 : 1.3, g.grey ? 5 : 2.1);
	}
	if (g.hair === 'curly')
		for (let i = 0; i < 9; i++) {
			const a = 180 + i * 22.5;
			const px = cx + Math.cos((a * Math.PI) / 180) * (rx + 2);
			const py = cy - 4 + Math.sin((a * Math.PI) / 180) * (ry + 1);
			loop(s, ellipse(px, py, 5, 4.5, 10), 1);
		}
	if (g.hair === 'long') {
		draw(s, [[cx - 4, topY + 1], [cx - rx - 4, cy - 6], [cx - rx - 7, cy + 22], [cx - rx - 2, cy + 34]], 1.3);
		draw(s, [[cx - 4, topY + 1], [cx + rx + 4, cy - 6], [cx + rx + 8, cy + 20], [cx + rx + 3, cy + 34]], 1.3);
		draw(s, [[cx - 2, topY + 3], [cx + 10, cy - 14], [cx + rx, cy - 8]], 1);
	}
	if (g.hair === 'sides')
		for (const side of [-1, 1])
			for (const lift of [0, 5, 10]) draw(s, [[cx + side * (rx - 1), cy - 8 - lift], [cx + side * (rx + 5), cy - 11 - lift], [cx + side * (rx + 2), cy - 14 - lift]], 1);
	if (g.hair === 'wisps') for (const i of [-2, 0, 2]) draw(s, [[cx + i * 4, topY + 1], [cx + i * 6, topY - 9], [cx + i * 7 + 3, topY - 12]], 0.8);

	if (g.hat === 'wizard') {
		draw(s, [[cx - 34, topY + 10], [cx - 12, topY + 2], [cx + 16, topY + 3], [cx + 36, topY + 12]], 1.6);
		draw(s, [[cx - 16, topY + 3], [cx - 4, topY - 26], [cx + 14, topY - 34], [cx + 8, topY - 22], [cx + 18, topY + 3]], 1.5);
		shade(s, [[cx + 2, topY + 2], [cx + 8, topY - 22], [cx + 18, topY + 3]], -0.9, 2.4);
	}
	if (g.wrinkles) {
		draw(s, arc(cx, topY + 14, 9, 2, 200, 340, 6), 0.8);
		draw(s, arc(cx, topY + 9, 7, 2, 200, 340, 6), 0.8);
		for (const side of [-1, 1]) draw(s, [[cx + side * (rx - 4), cy - 3], [cx + side * (rx - 8), cy - 1]], 0.7);
	}
	if (g.antenna) {
		draw(s, [[cx + 6, topY - 5], [cx + 8, topY - 12], [cx + 4, topY - 15], [cx + 10, topY - 20]], 1);
		dab(s, ellipse(cx + 11, topY - 22, 3, 3, 8), PINK);
		loop(s, ellipse(cx + 11, topY - 22, 2.6, 2.6, 10), 0.9);
	}
	return svg(s, g.bust ? '18 8 84 84' : undefined);
}

/** Writes `name.svg`, which follows the system theme, and `name.light.svg` and `name.dark.svg` in fixed palettes. */
export function write(name: string, drawing: string) {
	mkdirSync(OUT, { recursive: true });
	writeFileSync(new URL(`${name}.svg`, OUT), drawing);
	for (const palette of INK_PALETTES)
		writeFileSync(new URL(`${name}.${palette}.svg`, OUT), fixed(drawing.replace(PALETTES.system, PALETTES[palette]), palette));
	writePaletteSheet();
}

type CssNode = { readonly type: string; readonly name?: string; readonly start: number; readonly end: number; readonly prelude?: CssNode; readonly block?: CssNode };

// A drawing's own dark rules follow the system too; a fixed palette keeps them (dark) or drops them (light).
function fixed(drawing: string, palette: (typeof INK_PALETTES)[number]): string {
	const [first, ...rest] = drawing.split('<style>');
	return (
		first +
		rest
			.map((part) => {
				const close = part.indexOf('</style>');
				const css = part.slice(0, close);
				const { ast, diagnostics } = parse(css);
				if (diagnostics.length > 0) throw new Error(`a drawing's style does not parse: ${css.slice(0, 80)}`);
				let out = '';
				for (const node of ast.children as unknown as readonly CssNode[]) {
					const dark =
						node.type === 'Atrule' && node.name === 'media' && node.prelude && node.block &&
						css.slice(node.prelude.start, node.prelude.end).replaceAll(' ', '') === '(prefers-color-scheme:dark)';
					if (!dark) out += css.slice(node.start, node.end);
					else if (palette === 'dark' && node.block) out += css.slice(node.block.start + 1, node.block.end - 1);
				}
				return `<style>${out}${part.slice(close)}`;
			})
			.join('')
	);
}

// An <img> of a drawing shows the fixed palette while <html data-ink> names one; the site sets it only when its theme differs from the system's.
function writePaletteSheet() {
	const names = readdirSync(OUT)
		.filter((file) => file.endsWith('.light.svg'))
		.map((file) => file.slice(0, -'.light.svg'.length))
		.sort();
	const rules = INK_PALETTES.flatMap((palette) =>
		names.map((name) => `:root[data-ink='${palette}'] img[src='${INK_PATH}${name}.svg'] { content: url(${INK_PATH}${name}.${palette}.svg); }`),
	);
	writeFileSync(new URL('palette.css', OUT), `/* Written by scripts/example-art/kit.ts. */\n${rules.join('\n')}\n`);
}
