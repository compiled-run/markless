import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { compileToVolarMappings } from '../src/editor.ts';

const require = createRequire(import.meta.url);

// @tsrx/content-mapper resolves the tsconfig `tsrx.compiler` declaration and requires this
// subpath: the only seam through which it reaches the Markless compiler.
test('the editor compiler entry compiles TSRX the way the content mapper reaches it', () => {
	const entry = require('@markless/compiler/editor') as { compileToVolarMappings: typeof compileToVolarMappings };
	const compiled = entry.compileToVolarMappings(
		'export function App() @{ <span>ok</span> }',
		join(process.cwd(), 'packages/core/src/App.tsrx'),
		{ loose: true },
	);

	expect(compiled.sourceAst?.type).toBe('Program');
	expect(compiled.code).toContain('<span>ok</span>');
	expect(compiled.mappings.length).toBeGreaterThan(0);
});

// A `<` that cannot open a tag is literal markup text in TSRX but a malformed tag in TSX, so the
// generated document carries the entity, and only the mapping over that text grows.
test('escapes a literal less-than in markup text and keeps every other mapping on its own text', () => {
	const source = `export function App() @{\n\t<span><3 <= x</span>\n}`;
	const compiled = compileToVolarMappings(source, join(process.cwd(), 'packages/core/src/LessThanText.tsrx'));

	expect(compiled.code).toContain('<span>&lt;3 &lt;= x</span>');
	expect(compiled.code).not.toMatch(/<span><3/);
	const pairs = compiled.mappings.map((mapping) => ({
		source: source.slice(mapping.sourceOffsets[0], mapping.sourceOffsets[0]! + mapping.lengths[0]!),
		generated: compiled.code.slice(
			mapping.generatedOffsets[0],
			mapping.generatedOffsets[0]! + (mapping.generatedLengths ?? mapping.lengths)[0]!,
		),
	}));
	expect(pairs).toContainEqual({ source: '<3 <= x', generated: '&lt;3 &lt;= x' });
	for (const tagToken of ['<', 'span', '>', '</']) expect(pairs).toContainEqual({ source: tagToken, generated: tagToken });
});
