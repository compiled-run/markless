import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { CodePane } from './code-blocks.ts';

/** Every visible character with its style, whichever runs the highlighter cut the line into. */
export function paintedPanes(module: string): string {
	const painted = [...module.matchAll(/^export const (\w+)[^=]*= (.*);$/gm)].map(([, name, panes]) => [
		name,
		(JSON.parse(panes!) as CodePane[]).map(({ lines, ...file }) => ({
			...file,
			lines: lines.map((line) => [
				line.id,
				line.runs.flatMap((run) => [...run.text.replace(/\s/g, '')].map((char) => [char, run.style])),
			]),
		})),
	]);
	return JSON.stringify(painted);
}

/** Passes when the saved panes look the same; `vp test -u` rewrites them when they do not. */
export async function expectCodePanes(module: string, saved: URL): Promise<void> {
	if (paintedPanes(readFileSync(saved, 'utf8')) === paintedPanes(module)) return;
	await expect(module).toMatchFileSnapshot(saved.pathname);
}
