import type { P } from '../ink/ink.ts';
import { jitter } from '../ink/desk.ts';
import { lengthOf, pathOf, r1, resample } from '../ink/ink.ts';
import { LINES, VALUES } from './model.ts';

/** One run of a printed line in the site's code colours, light and dark; a colour is empty where the site uses the page's ink. */
export interface Token {
	readonly content: string;
	readonly color: string;
	readonly dark: string;
}

export const PRINT = { left: 1.08, padding: 1.65, step: 0.94, size: 0.64, advance: 0.384, indent: 0.768 };

export const columnU = (line: number, col: number) => PRINT.left + LINES[line]!.indent * PRINT.indent + col * PRINT.advance;
export const baselineV = (line: number) => PRINT.padding + PRINT.size + line * PRINT.step;

export function createPrintout() {
	const scale = 30;
	const point = (u: number, v: number): P => [r1(u * scale), r1(v * scale)];

	/** Each line split at every token and highlight edge, each piece placed at its own column so the font's width can never drift a highlight. */
	function lines(tokens: readonly (readonly Token[])[]) {
		return LINES.map((line, i) => {
			const cuts = new Set<number>([0, line.text.length]);
			for (const value of VALUES.filter((v) => v.line === i)) {
				const at = line.text.indexOf(value.text);
				cuts.add(at);
				cuts.add(at + value.text.length);
			}
			const washes = VALUES.filter((v) => v.line === i).map((v) => ({ key: v.key, from: line.text.indexOf(v.text), to: line.text.indexOf(v.text) + v.text.length }));
			const runs: { from: number; to: number; color: string; dark: string }[] = [];
			let col = -line.indent;
			for (const token of tokens[i] ?? []) {
				const from = col;
				col += token.content.length;
				if (col > 0) runs.push({ from: Math.max(0, from), to: col, color: token.color, dark: token.dark ?? '' });
			}
			for (const run of runs) cuts.add(run.from);
			const edges = [...cuts].filter((at) => at >= 0 && at <= line.text.length).sort((a, b) => a - b);
			return {
				key: i,
				pieces: edges
					.slice(0, -1)
					.map((from, k) => {
						const run = runs.find((r) => r.from <= from && from < r.to);
						return { key: k, text: line.text.slice(from, edges[k + 1]), tint: run?.color ? '--c:' + run.color + ';--cd:' + (run.dark || 'var(--ink)') : '', lit: washes.find((w) => w.from <= from && from < w.to)?.key ?? '', x: point(columnU(i, from), 0)[0] };
					})
					.filter((piece) => piece.text.trim() !== ''),
				y: point(0, baselineV(i))[1],
			};
		});
	}

	/** A highlighter pass over characters `from` to `to` of a line: a jittered centre line, its pen width in screen pixels, and its length for the draw-on. */
	function swipe(line: number, from: number, to: number, seed: number) {
		const v = baselineV(line) - PRINT.size * 0.34;
		const inset = PRINT.size * 0.42;
		const pts = jitter(resample([point(columnU(line, from) + inset, v + 0.03), point(columnU(line, to) - inset, v - 0.03)], 6), seed, 0.5);
		return { d: pathOf(pts), length: r1(lengthOf(pts) + 2), width: r1(PRINT.size * 1.14 * scale) };
	}

	const values = VALUES.map((value, k) => {
		const from = LINES[value.line]!.text.indexOf(value.text);
		return { key: k, part: value.key, line: value.line, text: value.text, ...swipe(value.line, from, from + value.text.length, 7000 + k * 7) };
	});

	/** A shaky pen line through sheet points, with its length for the draw-on. */
	function pen(points: readonly (readonly [number, number])[], seed: number, step = 4) {
		const pts: P[] = jitter(resample(points.map(([u, v]) => point(u, v)), step), seed, 0.7);
		return { d: pathOf(pts), length: r1(lengthOf(pts) + 2) };
	}

	/** A pen bracket hugging the left edge of lines `from` to `to`. */
	function bracket(from: number, to: number, seed: number) {
		const u = columnU(from, 0) - 0.42;
		const top = baselineV(from) - PRINT.size * 1.05;
		const bottom = baselineV(to) + PRINT.size * 0.4;
		return pen([[u + 0.3, top], [u, top + 0.08], [u, bottom - 0.08], [u + 0.3, bottom]], seed, 3);
	}

	/** A faint pencil line under characters `from` to `to` of a line. */
	const hint = (line: number, from: number, to: number, seed: number) => pen([[columnU(line, from) + 0.05, baselineV(line) + 0.16], [columnU(line, to) - 0.05, baselineV(line) + 0.14]], seed, 5).d;

	/** The screen box round characters `from` to `to` of a line, padded a little so a fingertip finds it. */
	function box(line: number, from: number, to: number) {
		const [x0, y0] = point(columnU(line, from) - 0.15, baselineV(line) - PRINT.step * 0.78);
		const [x1, y1] = point(columnU(line, to) + 0.15, baselineV(line) + PRINT.step * 0.22);
		return { x0, y0, x1, y1 };
	}

	return { scale, lines, values, bracket, hint, box };
}
