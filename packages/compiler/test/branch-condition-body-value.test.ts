import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A constant of the component body is gone once the page is served. Beside state in a branch's conditions it left the branch as
// first rendered, without a message. It is worked out again from its definition, as in text; one that cannot be stops the build.

const component = (markup: string, body = "const picture = id ? 'x' + id : '';") => `
import { computed, state } from '@markless/core';

const LIMIT = 3;

export function Row({ id }: { readonly id: string }) @{
	let preview = state('');
	${body}

	<div>
		${markup}
		<button onClick={() => (preview = 'new')}>choose</button>
	</div>
}
`;

async function compile(markup: string, body?: string) {
	const source = component(markup, body);
	const result = await compileTsrxModule({ filename: 'src/Row.tsrx', source, symbols: [] });
	const refusals = result.semanticGraph.diagnostics.filter(({ code }) => code === 'MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED');
	return { source, sites: result.semanticGraph.branchSites, bindings: result.semanticGraph.graphBindings, refusals };
}

const CASES = [
	['an @else if', '@if (preview) { <b>new</b> } @else if (picture) { <i>stored</i> } @else { <u>none</u> }', 'picture', "(preview) ? 0 : ((id ? 'x' + id : '')) ? 1 : 2"],
	['the first condition of a chain', '@if (picture) { <i>stored</i> } @else if (preview) { <b>new</b> }', 'picture', "((id ? 'x' + id : '')) ? 0 : (preview) ? 1 : 2"],
	['a condition of its own', '@if (preview && picture) { <b>both</b> }', 'preview && picture', "preview && (id ? 'x' + id : '')"],
	['a @switch', "@switch (preview) { @case picture: { <b>same</b> } @default: { <i>other</i> } }", 'picture', "(preview) === ((id ? 'x' + id : '')) ? 0 : 1"],
] as const;

test.each(CASES)('a body constant beside state in %s is followed through its definition', async (_, markup, _condition, decided) => {
	const { sites, bindings, refusals } = await compile(markup);
	expect(refusals).toEqual([]);
	const computed = bindings.find(({ id }) => id === sites[0]!.testComputedGraphNodeId);
	expect(computed?.functionSource).toBe(`() => ${decided}`);
	expect(computed?.dependencies?.map(({ source }) => source).sort()).toEqual(['id', 'preview']);
});

test.each(CASES)('a body value that cannot be worked out again, in %s, stops the build and is named', async (_, markup, condition) => {
	const { source, refusals } = await compile(markup, 'let picture = id; picture += 1;');
	expect(refusals).toHaveLength(1);
	expect(refusals[0]!.severity).toBe('error');
	expect(refusals[0]!.message).toContain('reads `picture`, a value of the component body');
	const span = refusals[0]!.primarySpan;
	expect(source.slice(span.start, span.end)).toBe(condition);
});

test.each([
	['a condition over the constant alone', '@if (picture) { <i>stored</i> } @else { <u>none</u> }', undefined],
	['a constant around a condition over state', '@if (picture) { <div>@if (preview) { <b>new</b> } @else { <i>stored</i> }</div> }', undefined],
	['a computed', '@if (preview) { <b>new</b> } @else if (picture) { <i>stored</i> }', "const picture = computed(() => (id ? 'x' + id : ''));"],
	['a prop', '@if (preview) { <b>new</b> } @else if (id) { <i>stored</i> }', undefined],
	['a module constant', '@if (preview.length > LIMIT) { <b>long</b> } @else if (preview) { <i>short</i> }', undefined],
])('%s builds', async (_, markup, body) => {
	const { refusals } = await compile(markup, body);
	expect(refusals).toEqual([]);
});

// Every computed is worked out at render, also one whose branch is not shown.
test('a condition inside another is only worked out while the outer one shows it', async () => {
	const { bindings, sites } = await compile(
		'@if (!picture) { <u>none</u> } @else { <div>@if (preview === picture.kind.name) { <b>same</b> } @else { <i>other</i> }</div> }',
		'const picture = id ? { kind: { name: id } } : undefined;',
	);
	const inner = sites.find(({ testSource }) => testSource === 'preview === picture.kind.name')!;
	const picture = '(id ? { kind: { name: id } } : undefined)';
	expect(bindings.find(({ id }) => id === inner.testComputedGraphNodeId)?.functionSource).toBe(
		`() => (!(!${picture})) ? preview === ${picture}.kind.name : undefined`,
	);
});

test('a function of the body a condition calls is followed as well', async () => {
	const { bindings, sites, refusals } = await compile(
		"@switch (preview) { @case winter(): { <b>winter</b> } @case 'new': { <i>new</i> } }",
		'const winter = () => id;',
	);
	expect(refusals).toEqual([]);
	const decided = bindings.find(({ id }) => id === sites[0]!.testComputedGraphNodeId);
	expect(decided?.dependencies?.map(({ source }) => source).sort()).toEqual(['id', 'preview']);
});
