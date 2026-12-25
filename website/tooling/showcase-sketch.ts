// Draws each showcase card in the hand of the ink logos: one ink, tapered fineliner outlines, diagonal hatching for tone.
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hatch, hull, outline, type P, pathOf, resample } from '../components/figures/ink/ink.ts';
import { angleOf, CAST_LAYERS, HATCH, SHEET, SHEET_OVER, SHEET_UNDER, SKETCH_DIR, sketchFile, VIEW } from '../components/docs/showcase/sketch.ts';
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

function sheet(seed: number, angle: number) {
	const centre: P = [SHEET.cx, SHEET.cy];
	const at = turn(centre, angle);
	const m = SHEET.margin;
	const corners = box(SHEET.cx - SHEET.w / 2 - m, SHEET.cy - SHEET.h / 2 - m, SHEET.cx + SHEET.w / 2 + m, SHEET.cy + SHEET.h / 2 + m).map(at);
	const print = box(SHEET.cx - SHEET.w / 2, SHEET.cy - SHEET.h / 2, SHEET.cx + SHEET.w / 2, SHEET.cy + SHEET.h / 2).map(at);
	const cast = hull([...corners, ...corners.map(([x, y]) => [x + 6, y + 7] as P)]);
	return {
		shade: pathOf(cast, true),
		hatch: hatch(cast, HATCH, 2.6, seed + 2, { cluster: 4, skip: 0.1, trim: 0.25 }),
		paper: pathOf(corners, true),
		texture: hatch(print, HATCH, 3.4, seed + 3, { cluster: 6, skip: 0.15, trim: 0.3 }),
		ink: outline(resample(corners, 4, true), { ...pen, w: 1.5, centre, seed: seed + 4 }) + outline(resample(print, 4, true), { ...pen, w: 0.6, wobble: 0.3, seed: seed + 5 }),
	};
}

/** One card's sketch as an SVG file of named layers, drawn by the card with `<use>`. */
export function showcaseSketch(app: ShowcaseApp, at: number): string {
	const seed = seedOf(app.slug);
	const s = sheet(seed, angleOf(at));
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

/** Every sketch file, by file name in `public/showcase/sketch/`, the same each run. */
export function showcaseSketches(apps: readonly ShowcaseApp[]): Map<string, string> {
	return new Map(apps.map((app, at) => [sketchFile(app.slug).slice(SKETCH_DIR.length), showcaseSketch(app, at)]));
}

/** Replaces the files in `dir` with the sketches `apps` need. */
export async function writeShowcaseSketches(dir: string, apps: readonly ShowcaseApp[]): Promise<number> {
	const files = showcaseSketches(apps);
	await mkdir(dir, { recursive: true });
	for (const name of await readdir(dir)) if (!files.has(name)) await rm(resolve(dir, name));
	for (const [name, text] of files) await writeFile(resolve(dir, name), text);
	return files.size;
}
