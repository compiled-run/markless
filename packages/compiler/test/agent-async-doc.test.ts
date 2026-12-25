import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { markdownToMdast, type MdastNode } from 'satteri';
import { expect, test } from 'vitest';
import { messages, STRICT_OPTIONS, typeDiagnostics } from '../../../scripts/test-utils/typescript.ts';
import { collectTsrxModuleDiagnostics } from '../src/collect-diagnostics.ts';
import { compileTsrxModule } from '../src/index.ts';

// agent/async.md ships in the @markless/core tarball and is what agents copy from.
const doc = readFileSync(resolve(import.meta.dirname, '../../core/agent/async.md'), 'utf8');
const tree = markdownToMdast(doc);

function nodes(node: MdastNode, type: string): MdastNode[] {
	const own = node.type === type ? [node] : [];
	const children = 'children' in node && Array.isArray(node.children) ? (node.children as MdastNode[]) : [];
	return [...own, ...children.flatMap((child) => nodes(child, type))];
}

const blocks = nodes(tree, 'code').filter((node) => 'lang' in node && node.lang === 'tsrx');

test('the page has tsrx examples to check', () => {
	expect(blocks.length).toBeGreaterThan(1);
});

test.each(blocks.map((block, index) => [index, 'value' in block ? String(block.value) : '']))(
	'tsrx block %i compiles as a whole component with no errors',
	async (index, source) => {
		const result = await compileTsrxModule({ filename: `src/block-${index}.tsui`, source, symbols: [] });
		const errors = collectTsrxModuleDiagnostics(result).filter((diagnostic) => diagnostic.severity === 'error');
		expect(errors.map((diagnostic) => `${diagnostic.code}: ${diagnostic.message}`)).toEqual([]);
	},
);

// The codes are checked by the type checker against the compiler's own diagnostic code unions.
function codesOutsideUnion(codes: readonly string[]): string[] {
	const artifacts = resolve(import.meta.dirname, '../src/artifacts.ts');
	const probe = resolve(import.meta.dirname, '../src/__agent-doc-codes.ts');
	const probeSource = `import type { SemanticGraphDiagnostic, StateLoweringDiagnostic } from './artifacts.ts';
type Code = SemanticGraphDiagnostic['code'] | StateLoweringDiagnostic['code'];
${codes.map((code, index) => `export const code${index}: Code = ${JSON.stringify(code)};`).join('\n')}
`;
	const diagnostics = typeDiagnostics(
		[probe, artifacts],
		{ ...STRICT_OPTIONS, allowImportingTsExtensions: true },
		new Map([[probe, probeSource]]),
	);
	return messages(diagnostics.filter((diagnostic) => diagnostic.fileName === probe));
}

test('every build error the page lists is a compiler code', { timeout: 60_000 }, () => {
	const named = [
		...new Set(
			nodes(tree, 'inlineCode')
				.map((node) => ('value' in node ? String(node.value) : ''))
				.filter((value) => value.startsWith('MARKLESS_')),
		),
	];
	expect(named.length).toBeGreaterThan(3);
	expect(codesOutsideUnion(named)).toEqual([]);
});
