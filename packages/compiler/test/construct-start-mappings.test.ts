import ts from 'typescript';
import { expect, test } from 'vitest';
import { compileToVolarMappings } from '../src/editor.ts';
import { compileToVolarMappings as compileStrict } from '../src/editor-strict.ts';

type Mapping = ReturnType<typeof compileToVolarMappings>['mappings'][number];

const cursor = '§';

function marked(text: string): { readonly source: string; readonly at: number } {
	const end = text.indexOf(cursor);
	return { source: text.replace(cursor, ''), at: end - 1 };
}

function completionMappingsOver(mappings: readonly Mapping[], at: number): Mapping[] {
	return mappings.filter(
		(mapping) =>
			mapping.data.completion &&
			mapping.sourceOffsets[0] <= at &&
			mapping.sourceOffsets[0] + mapping.lengths[0] >= at + 1,
	);
}

function isCompletionOnly(mapping: Mapping): boolean {
	const { completion, verification, semantic, navigation, structure, format } = mapping.data;
	return completion && !verification && !semantic && !navigation && !structure && !format;
}

function syntaxErrors(code: string): readonly string[] {
	const output = ts.transpileModule(code, {
		fileName: 'module.tsx',
		reportDiagnostics: true,
		compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ES2022 },
	});
	return (output.diagnostics ?? []).map((diagnostic) =>
		ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
	);
}

const sites = {
	'a component body statement position, before the rendered element': `export function Ticket({ seat }: { seat: string }) @{
	const row = seat.slice(0, 1);
	@§
	<section data-row={row}>{seat}</section>
}
`,
	'a component body statement position, before another construct': `export function Shelf({ books }: { books: string[] }) @{
	let open = true;
	@§
	@if (open) {
		<ul>{books.length}</ul>
	}
}
`,
	'after a closed @if that renders the body': `export function Lamp({ lit }: { lit: boolean }) @{
	@if (lit) { <b>on</b> } @§
}
`,
	'after a closed @for that renders the body': `export function Row({ cells }: { cells: string[] }) @{
	@for (const cell of cells) { <td>{cell}</td> } @§
}
`,
	'among element children': `export function Deck() @{
	<article>
		@§
		<header />
	</article>
}
`,
	'after a closed @if among children': `export function Badge({ shown }: { shown: boolean }) @{
	<div>
		@if (shown) {
			<em />
		} @§
	</div>
}
`,
	'after a closed @for among children': `export function Rack({ tools }: { tools: string[] }) @{
	<ol>
		@for (const tool of tools) {
			<li>{tool}</li>
		} @§
	</ol>
}
`,
	'after a closed @try among children': `export function Feed({ url }: { url: string }) @{
	<main>
		@try {
			<p>{url}</p>
		} @§
	</main>
}
`,
	'inside @switch': `export function Mood({ level }: { level: number }) @{
	<span>
		@switch (level) {
			@case 1: {
				<i>low</i>
			}
			@§
		}
	</span>
}
`,
};

// A fatal compile hands the editor host the authored file mapped whole for completion.
const fatal = new Set<string>(['after a closed @try among children', 'inside @switch']);

test.each(Object.entries(sites).filter(([site]) => !fatal.has(site)))(
	'a lone @ at %s maps for completion',
	(_site, text) => {
		const { source, at } = marked(text);
		const compiled = compileToVolarMappings(source, 'sites.tsrx');
		expect(completionMappingsOver(compiled.mappings, at)).not.toHaveLength(0);
	},
);

test.each([...fatal])('a lone @ %s leaves the file fatal for the editor host', (site) => {
	const { source } = marked(sites[site as keyof typeof sites]);
	expect(() => compileToVolarMappings(source, 'sites.tsrx')).toThrow(
		expect.objectContaining({ type: 'fatal' }),
	);
});

const removedByRecovery = [
	'a component body statement position, before the rendered element',
	'a component body statement position, before another construct',
	'after a closed @if that renders the body',
	'after a closed @for that renders the body',
] as const;

test.each(removedByRecovery)(
	'a lone @ the recovery removes at %s maps only for completion, to a generated @ inside a comment',
	(site) => {
		const { source, at } = marked(sites[site]);
		const compiled = compileToVolarMappings(source, 'sites.tsrx');
		const [mapping, ...others] = completionMappingsOver(compiled.mappings, at);
		expect(others).toEqual([]);
		expect(isCompletionOnly(mapping!)).toBe(true);
		const generatedAt = mapping!.generatedOffsets[0];
		expect(compiled.code.slice(generatedAt - 2, generatedAt + 3)).toBe('/*@*/');
		expect(syntaxErrors(compiled.code)).toEqual([]);
		// The checker compiles without recovery, so it still reports the half-typed construct.
		expect(() => compileStrict(source, 'sites.tsrx')).toThrow();
	},
);

test('a body without a lone @ gets no completion-only construct mapping', () => {
	const { source } = marked(sites['a component body statement position, before the rendered element']);
	const complete = source.replace('\t@\n', '');
	const compiled = compileToVolarMappings(complete, 'sites.tsrx');
	expect(compiled.mappings.filter(isCompletionOnly)).toEqual([]);
	expect(compiled.code).not.toContain('/*@*/');
	expect(compileStrict(complete, 'sites.tsrx').code).toBe(compiled.code);
});

test('the mappings after the restored @ still land on their authored text', () => {
	const { source } = marked(sites['a component body statement position, before the rendered element']);
	const compiled = compileToVolarMappings(source, 'sites.tsrx');
	for (const mapping of compiled.mappings) {
		if (!mapping.data.verification || mapping.lengths[0] !== mapping.generatedLengths[0]) continue;
		const authored = source.slice(mapping.sourceOffsets[0], mapping.sourceOffsets[0] + mapping.lengths[0]);
		const generated = compiled.code.slice(
			mapping.generatedOffsets[0],
			mapping.generatedOffsets[0] + mapping.generatedLengths[0],
		);
		expect(generated).toBe(authored);
	}
});
