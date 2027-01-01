import { readdir, readFile } from 'node:fs/promises';
import { MARKLESS_SOURCE_ENDINGS } from '@markless/compiler/source-files';
import { join, resolve } from 'pathe';
import { expect, test } from 'vitest';
import type { Node } from '@markless/yuku/yuku';
import { analyzeModule, findAll } from '../../compiler/src/js-ast.ts';
import { DOCUMENT_FILE, PAGE_ENDING_PATTERN, PAGE_FILE } from '../src/page-files.ts';
import { PAGE_EXTENSIONS } from '../src/route-manifest.ts';

// Vite reads a glob from the source text and browser code stays short with a literal, so both repeat the shared list.

const entries = resolve(import.meta.dirname, '../src/vite/entries');

function globPatterns(call: Node): string[] {
	if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') return [];
	const { object, property } = call.callee;
	if (
		object.type !== 'MetaProperty' ||
		property.type !== 'Identifier' ||
		property.name !== 'glob'
	)
		return [];
	const [patterns] = call.arguments;
	if (!patterns) return [];
	return findAll(patterns, 'Literal').flatMap((literal) =>
		literal.type === 'Literal' && typeof literal.value === 'string' ? [literal.value] : [],
	);
}

test('every page and document glob of the router entries names the endings Markless reads', async () => {
	const globs = (
		await Promise.all(
			(await readdir(entries)).map(async (entry) => {
				const { program } = analyzeModule(await readFile(join(entries, entry), 'utf8'), {
					path: entry,
				});
				return findAll(program, 'CallExpression')
					.flatMap(globPatterns)
					.map((pattern) => ({ entry, pattern }));
			}),
		)
	).flat();
	expect(globs.map(({ entry }) => entry)).toEqual(
		expect.arrayContaining([
			'client-entry.ts',
			'prerender-wake-entry.ts',
			'resume-modules.ts',
			'route-discovery.ts',
			'server-entry.ts',
		]),
	);
	const allowed = [
		...[...MARKLESS_SOURCE_ENDINGS, '.mdx', '.md'].map((ending) => `/pages/**/*${ending}`),
		...MARKLESS_SOURCE_ENDINGS.map((ending) => `/document${ending}`),
	];
	expect(new Set(globs.map(({ pattern }) => pattern))).toEqual(new Set(allowed));
});

test('the page patterns name the endings Markless reads', () => {
	const endings = [...MARKLESS_SOURCE_ENDINGS, '.mdx', '.md'];
	expect([...PAGE_EXTENSIONS]).toEqual(endings);
	expect(PAGE_ENDING_PATTERN).toBe(endings.map((ending) => ending.slice(1)).join('|'));
	expect(PAGE_FILE.source).toBe(`^pages\\/.+\\.(?:${PAGE_ENDING_PATTERN})$`);
	expect(MARKLESS_SOURCE_ENDINGS.map((ending) => `document${ending}`)).toEqual([DOCUMENT_FILE]);
});
