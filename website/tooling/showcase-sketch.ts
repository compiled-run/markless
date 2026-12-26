// Draws each showcase card in the hand of the ink logos: one ink, tapered fineliner outlines, diagonal hatching for tone.
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hatch, hull, outline, type P, pathOf, resample } from '../components/figures/ink/ink.ts';
import { angleOf, CAST_LAYERS, geometry, HATCH, SHEET_OVER, SHEET_UNDER, SIZES, SKETCH_DIR, type SketchSize, sketchFile } from '../components/docs/showcase/sketch.ts';
import type { ShowcaseApp } from '../components/docs/showcase/types.ts';

const seedOf = (text: string) => [...text].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261) % 100000;

const turn = (centre: P, degrees: number) => {
	const a = (degrees * Math.PI) / 180;
	const c = Math.cos(a);
	const s = Math.sin(a);
	return ([x, y]: P): P => [centre[0] + (x - centre[0]) * c - (y - centre[1]) * s, centre[1] + (x - centre[0]) * s + (y - centre[1]) * c];
};

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const strokes = (d: string) => `<path fill="none" d="${d}"/>`;
const shapes = (d: string) => `<path stroke="none" d="${d}"/>`;

const pen = { heavy: 0.5, wobble: 0.5, over: 1.2 };

function sheet(seed: number, angle: number, size: SketchSize) {
	const { sheet: SHEET, cast: [dx, dy] } = geometry(size);
	const centre: P = [SHEET.cx, SHEET.cy];
	const at = turn(centre, angle);
	const m = SHEET.margin;
	const corners = box(SHEET.cx - SHEET.w / 2 - m, SHEET.cy - SHEET.h / 2 - m, SHEET.cx + SHEET.w / 2 + m, SHEET.cy + SHEET.h / 2 + m).map(at);
	const print = box(SHEET.cx - SHEET.w / 2, SHEET.cy - SHEET.h / 2, SHEET.cx + SHEET.w / 2, SHEET.cy + SHEET.h / 2).map(at);
	const off = ([x, y]: P): P => [x + dx, y + dy];
	const cast = hull([...corners, ...corners.map(off)]);
	const [, topRight, bottomRight, bottomLeft] = corners as [P, P, P, P];
	// Long strokes across a level sheet would poke out of its lit edges, so only the strip of shadow that shows is hatched.
	const shadow = angle === 0 ? [topRight, off(topRight), off(bottomRight), off(bottomLeft), bottomLeft, bottomRight] : cast;
	return {
		shade: pathOf(cast, true),
		hatch: hatch(shadow, HATCH, 2.6, seed + 2, { cluster: 4, skip: 0.1, trim: 0.25 }),
		paper: pathOf(corners, true),
		texture: hatch(print, HATCH, 3.4, seed + 3, { cluster: 6, skip: 0.15, trim: 0.3 }),
		ink: outline(resample(corners, 4, true), { ...pen, w: 1.5, centre, seed: seed + 4 }) + outline(resample(print, 4, true), { ...pen, w: 0.6, wobble: 0.3, seed: seed + 5 }),
	};
}

/** One app's sketch at one size, as an SVG file of named layers the page draws with `<use>`. */
export function showcaseSketch(app: ShowcaseApp, at: number, size: SketchSize): string {
	const seed = seedOf(app.slug);
	const s = sheet(seed, angleOf(at, size), size);
	const VIEW = geometry(size).view;
	const layers: Record<(typeof CAST_LAYERS)[number] | typeof SHEET_UNDER | (typeof SHEET_OVER)[number], string> = {
		'sheet-shade': shapes(s.shade),
		'sheet-hatch': strokes(s.hatch),
		'sheet-paper': shapes(s.paper),
		'sheet-texture': strokes(s.texture),
		'sheet-ink': shapes(s.ink),
	};
	const groups = Object.entries(layers).map(([id, body]) => `<g id="${id}">${body}</g>`).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}"><defs>${groups}</defs></svg>\n`;
}

/** Every sketch file at every size, by file name in `public/showcase/sketch/`, the same each run. */
export function showcaseSketches(apps: readonly ShowcaseApp[]): Map<string, string> {
	const sizes = Object.keys(SIZES) as SketchSize[];
	return new Map(apps.flatMap((app, at) => sizes.map((size) => [sketchFile(app.slug, size).slice(SKETCH_DIR.length), showcaseSketch(app, at, size)] as const)));
}

/** Replaces the files in `dir` with the sketches `apps` need. */
export async function writeShowcaseSketches(dir: string, apps: readonly ShowcaseApp[]): Promise<number> {
	const files = showcaseSketches(apps);
	await mkdir(dir, { recursive: true });
	for (const name of await readdir(dir)) if (!files.has(name)) await rm(resolve(dir, name));
	for (const [name, text] of files) await writeFile(resolve(dir, name), text);
	return files.size;
}
