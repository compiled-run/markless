import { compileToVolarMappings } from '@markless/compiler/editor';
import { describe, expect, test } from 'vitest';

// The TSUI language server closes a tag only when the typed `>` maps and the element whose
// opening tag ends there is marked `unclosed` in the returned source tree.

type TreeNode = {
	readonly type?: string;
	readonly start?: number;
	readonly end?: number;
	readonly unclosed?: boolean;
	readonly openingElement?: TreeNode;
	readonly openingFragment?: TreeNode;
};

const board = `import Panel from './Panel.tsui';
import { state } from '@markless/core';

export default function Board() @{
	let count = state(0);
	<main>
		<h1>Board</h1>
		@try {
			<p>{count}</p>
		} @pending {
			<p>wait</p>
		}
		@if (count > 1) {
			<p>many</p>
		}
		<ul>
			@for (const item of [1, 2]; key item) {
				<li>{item}</li>
			}
		</ul>
		<footer title={String(count)} />
	</main>
}
`;

const ledger = `export default function Ledger() @{
	<section>
		<header>Ledger</header>
		<table>
			<tbody>
				@for (const row of ['a', 'b']; key row) {
					<tr>
						<td>{row}</td>
					</tr>
				}
			</tbody>
		</table>
	</section>
}
`;

function typedAt(source: string, after: string, typed: string): { text: string; cursor: number } {
	const anchor = source.indexOf(after);
	if (anchor < 0) throw new Error(`missing anchor ${after}`);
	const at = anchor + after.length;
	return {
		text: `${source.slice(0, at)}${typed.replace('§', '')}${source.slice(at)}`,
		cursor: at + typed.indexOf('§'),
	};
}

function openingEndingAt(node: unknown, end: number): TreeNode | undefined {
	if (!node || typeof node !== 'object') return undefined;
	if (Array.isArray(node)) {
		for (const child of node) {
			const found = openingEndingAt(child, end);
			if (found) return found;
		}
		return undefined;
	}
	const candidate = node as TreeNode;
	const opening = candidate.openingElement ?? candidate.openingFragment;
	if (opening?.end === end) return candidate;
	for (const [key, value] of Object.entries(node)) {
		if (key === 'loc' || key === 'metadata') continue;
		const found = openingEndingAt(value, end);
		if (found) return found;
	}
	return undefined;
}

function typedTagFacts(text: string, cursor: number) {
	const result = compileToVolarMappings(text, 'Board.tsui', { loose: true });
	// The TSUI language server looks the typed `>` up as a mapping of its own.
	const typedClose = result.mappings.find(
		(mapping) =>
			mapping.data.completion &&
			mapping.sourceOffsets[0] === cursor - 1 &&
			mapping.lengths[0] === 1,
	);
	return {
		result,
		typedCloseMapped: typedClose !== undefined,
		element: openingEndingAt(result.sourceAst, cursor),
	};
}

const openTags = [
	['a tag typed above an @try block', board, '<h1>Board</h1>\n', '\t\t<div>§\n'],
	[
		'a component typed above an @try block',
		board,
		'<h1>Board</h1>\n',
		'\t\t<Panel tone="calm">§\n',
	],
	['a fragment typed above an @try block', board, '<h1>Board</h1>\n', '\t\t<>§\n'],
	['a tag typed first in an @try block', board, '\t\t@try {\n', '\t\t\t<div>§\n'],
	['a fragment typed last in an @try block', board, '<p>{count}</p>\n', '\t\t\t<>§\n'],
	['a tag typed in an @pending block', board, '<p>wait</p>\n', '\t\t\t<span>§\n'],
	['a tag typed in an @if block', board, '<p>many</p>\n', '\t\t\t<em>§\n'],
	['a fragment typed in an @if block', board, '\t\t@if (count > 1) {\n', '\t\t\t<>§\n'],
	['a tag typed in an @for row', board, '<li>{item}</li>\n', '\t\t\t\t<b>§\n'],
	['a tag typed between two elements', board, '</ul>\n', '\t\t<aside>§\n'],
	['a fragment typed between two elements', board, '</ul>\n', '\t\t<>§\n'],
	[
		'a tag typed last in the template',
		board,
		'<footer title={String(count)} />\n',
		'\t\t<nav>§\n',
	],
	[
		'a tag typed in an attribute expression',
		board,
		'<footer title={String(count)}',
		' slot={<i>§}',
	],
	['a tag typed in a table row', ledger, '<td>{row}</td>\n', '\t\t\t\t\t\t<td>§\n'],
	['a tag typed above a table', ledger, '<header>Ledger</header>\n', '\t\t<Panel>§\n'],
	[
		'a tag typed as a whole component body',
		ledger,
		'}\n',
		'\nexport function Note() @{\n\t<p>§\n}\n',
	],
] as const;

describe('an open tag typed into a template', () => {
	test.each(openTags)(
		'%s keeps the file compiled, the > mapped and the element unclosed',
		(_name, source, after, typed) => {
			const { text, cursor } = typedAt(source, after, typed);
			const facts = typedTagFacts(text, cursor);

			expect(facts.typedCloseMapped).toBe(true);
			expect(facts.element?.unclosed).toBe(true);
		},
	);
});

test.each([
	['a tag typed as the last text of the file', 'export default function Note() @{\n\t<p>§'],
	['a tag typed after a sibling as the last text of the file', 'export default function Note() @{\n\t<hr />\n\t<p>§'],
	['a fragment typed as the last text of the file', 'export default function Note() @{\n\t<>§'],
])('%s keeps the file compiled, the > mapped and the element unclosed', (_name, marked) => {
	const facts = typedTagFacts(marked.replace('§', ''), marked.indexOf('§'));

	expect(facts.typedCloseMapped).toBe(true);
	expect(facts.element?.unclosed).toBe(true);
});

test('a self-closing tag compiles as written and nothing is marked unclosed', () => {
	const { text, cursor } = typedAt(board, '<h1>Board</h1>\n', '\t\t<div />§\n');
	const facts = typedTagFacts(text, cursor);

	expect(facts.result.errors).toEqual([]);
	expect(JSON.stringify(facts.result.sourceAst)).not.toContain('"unclosed":true');
});

test('a tag retyped above children it already closes is not marked unclosed', () => {
	const { text, cursor } = typedAt(
		board,
		'<h1>Board</h1>\n',
		'\t\t<div>§\n\t\t\t<p>held</p>\n\t\t</div>\n',
	);
	const facts = typedTagFacts(text, cursor);

	expect(facts.typedCloseMapped).toBe(true);
	expect(facts.element?.unclosed).not.toBe(true);
});
