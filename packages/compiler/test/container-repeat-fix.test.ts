import { expect, test } from 'vitest';
import type { SourceEdit } from '../src/diagnostics.ts';
import { compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// The refusal of a child with top-level rows points at the child's @for and carries the edits that wrap it.

const child = (name: string, rows: string) => `export function ${name}({ items }) @{
	<>
		@for (const item of items; key item.key) {
			${rows}
		}
	</>
}
`;

const parent = (name: string, file: string) => `import { ${name} } from './${file}';
export default function Page({ items }) @{
	<p><${name} items={items} /></p>
}
`;

const apply = (source: string, edits: ReadonlyArray<SourceEdit>) =>
	[...edits]
		.sort((left, right) => right.start - left.start)
		.reduce(
			(text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end),
			source,
		);

async function refusal(name: string, file: string, childSource: string) {
	const [childResult] = await compileTsrxModulesWithInterfaces([
		{ filename: `src/${file}`, source: childSource, importSource: `./${file}` },
	]);
	const page = await compileTsrxModule({
		filename: 'src/page.tsrx',
		source: parent(name, file),
		symbols: [],
		importedModuleInterfaces: { [`./${file}`]: childResult!.moduleGraphInterface },
	});
	const diagnostic = page.semanticGraph.diagnostics.find(
		(entry) => entry.code === 'MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT',
	);
	expect(diagnostic).toBeDefined();
	return diagnostic!;
}

test('the fix names the @for in the child file and the call site stays primary', async () => {
	const source = child(
		'Marks',
		'@if (item.code) { <code>{item.text}</code> } @else { <>{item.text}</> }',
	);
	const diagnostic = await refusal('Marks', 'term.tsrx', source);
	expect(diagnostic.primarySpan?.filename).toBe('src/page.tsrx');
	expect(diagnostic.fix?.span.filename).toBe('src/term.tsrx');
	expect(source.slice(diagnostic.fix!.span.start, diagnostic.fix!.span.start + 4)).toBe('@for');
	expect(diagnostic.fix?.primaryLabel).toBe('<Marks> used here');
	expect(diagnostic.fix?.choices?.map((choice) => choice.label)).toEqual(['<span>']);
});

test('applying the offered edit wraps the @for, re-indented, and the parent then compiles', async () => {
	const source = child(
		'Marks',
		'@if (item.code) { <code>{item.text}</code> } @else { <>{item.text}</> }',
	);
	const diagnostic = await refusal('Marks', 'term.tsrx', source);
	const fixed = apply(source, diagnostic.fix!.choices![0]!.edits);
	expect(fixed).toBe(`export function Marks({ items }) @{
	<>
		<span>
			@for (const item of items; key item.key) {
				@if (item.code) { <code>{item.text}</code> } @else { <>{item.text}</> }
			}
		</span>
	</>
}
`);
	const [childResult] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/term.tsrx', source: fixed, importSource: './term.tsrx' },
	]);
	const page = await compileTsrxModule({
		filename: 'src/page.tsrx',
		source: parent('Marks', 'term.tsrx'),
		symbols: [],
		importedModuleInterfaces: { './term.tsrx': childResult!.moduleGraphInterface },
	});
	expect(
		page.semanticGraph.diagnostics
			.filter((entry) => entry.severity === 'error')
			.map((entry) => entry.code),
	).toEqual([]);
});

test('list rows offer both list elements, and block rows a div', async () => {
	const items = await refusal('Items', 'items.tsrx', child('Items', '<li>{item.text}</li>'));
	expect(items.fix?.choices?.map((choice) => choice.label)).toEqual(['<ul>', '<ol>']);
	const cards = await refusal(
		'Cards',
		'cards.tsrx',
		child('Cards', '<section>{item.text}</section>'),
	);
	expect(cards.fix?.choices?.map((choice) => choice.label)).toEqual(['<div>']);
});

test('rows that render another component offer a choice, since its markup is not known here', async () => {
	const source = `function Chip({ text }) @{
	<em>{text}</em>
}
${child('Chips', '<Chip text={item.text} />')}`;
	const diagnostic = await refusal('Chips', 'chips.tsrx', source);
	expect(diagnostic.fix?.choices?.map((choice) => choice.label)).toEqual(['<span>', '<div>']);
});

test('rows mixing elements that need different parents get no edit and say why', async () => {
	const diagnostic = await refusal(
		'Mixed',
		'mixed.tsrx',
		child('Mixed', '@if (item.head) { <dt>{item.text}</dt> } @else { <li>{item.text}</li> }'),
	);
	expect(diagnostic.fix?.choices).toBeUndefined();
	expect(diagnostic.fix?.noEditReason).toMatch(/no one element fits/);
});
