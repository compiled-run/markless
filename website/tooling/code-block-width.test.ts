import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findCodeBlocks } from './code-blocks.ts';
import { PAGES_DIR, shippedPages } from './docs-pages.ts';

// Matches the code column of a <Code> block shown beside its live preview.
const CODE_BLOCK_MAX_COLUMNS = 50;
const TAB_COLUMNS = 2;

// Pages approved with longer lines; a count may only go down.
const LONG_LINES: Record<string, number> = {
	'build/shared.mdx': 5,
	'how-it-works/compiler.mdx': 29,
	'how-it-works/index.mdx': 42,
	'how-it-works/payload.mdx': 18,
	'how-it-works/the-big-idea.mdx': 2,
	'index.mdx': 8,
	'router/middleware.mdx': 14,
	'router/pages.mdx': 11,
	'tooling/diagnostics.mdx': 1,
};

function columns(line: string): number {
	return line.replaceAll('\t', ' '.repeat(TAB_COLUMNS)).length;
}

describe('<Code> block line width', () => {
	const files = shippedPages().map((page) => join(PAGES_DIR, page));

	it('finds pages with <Code> blocks', () => {
		const withBlocks = files.filter(
			(file) => findCodeBlocks(readFileSync(file, 'utf8'), file).length > 0,
		);
		expect(withBlocks.length).toBeGreaterThan(10);
	});

	it(`keeps every line within ${CODE_BLOCK_MAX_COLUMNS} columns`, () => {
		const tooLong: string[] = [];
		const counts: Record<string, number> = {};
		for (const file of files) {
			const page = relative(PAGES_DIR, file);
			const found: string[] = [];
			const source = readFileSync(file, 'utf8');
			const pageLines = source.split('\n');
			for (const block of findCodeBlocks(source, file)) {
				let at = block.startLine + 1;
				for (const codeFile of block.files) {
					while (!pageLines[at]!.includes(`title="${codeFile.name}"`)) at++;
					const fenceLine = at;
					codeFile.code.split('\n').forEach((line, index) => {
						if (columns(line) <= CODE_BLOCK_MAX_COLUMNS) return;
						found.push(
							`${page}:${fenceLine + index + 2} (${codeFile.name}) ` +
								`is ${columns(line)} columns: ${line.trim()}`,
						);
					});
					at++;
				}
			}
			if (found.length > 0) counts[page] = found.length;
			if (found.length > (LONG_LINES[page] ?? 0)) tooLong.push(...found);
		}
		expect(tooLong).toEqual([]);
		expect(counts).toEqual(LONG_LINES);
	});
});
