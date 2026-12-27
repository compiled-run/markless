import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// Parentheses only group: an expression the compiler keeps current without them
// stays current with them, in text, attributes and child props alike.
async function compile(markup: string) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `import { state } from '@markless/core';
function Badge(props: { readonly label: string }) @{
	<i>{props.label}</i>
}
export default function Page() @{
	let mode = state('x');
	let count = state(0);
	let names = state(['a', 'b']);
	${markup}
}
`,
		symbols: [],
	});
	return result;
}

function derive(
	result: Awaited<ReturnType<typeof compile>>,
	graphNodeId: string | undefined,
	values: Record<string, unknown>,
) {
	const binding = result.semanticGraph.graphBindings.find(
		(candidate) => candidate.id === graphNodeId,
	);
	const names = Object.keys(values);
	return new Function(...names, `return (${binding?.functionSource})();`)(
		...names.map((name) => values[name]),
	) as unknown;
}

test.each([
	{
		markup: `<p onClick={() => count++}>{(mode === 'x' ? 'text: ' : 'title: ') + count}</p>`,
		values: { mode: 'y', count: 2 },
		expected: 'title: 2',
	},
	{
		markup: `<p onClick={() => count++}>{(count + 1) * 2}</p>`,
		values: { count: 4 },
		expected: 10,
	},
	{
		markup: `<p onClick={() => count++}>{(mode || 'none').toUpperCase()}</p>`,
		values: { mode: '' },
		expected: 'NONE',
	},
	{
		markup: `<p onClick={() => count++}>{(names.length > count && mode) + '!'}</p>`,
		values: { names: ['a', 'b'], count: 1, mode: 'x' },
		expected: 'x!',
	},
])('a grouped text expression gets one derive: $markup', async ({ markup, values, expected }) => {
	const result = await compile(markup);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const [update, ...rest] = result.protocolView.domUpdates.filter(
		(candidate) => candidate.target?.kind === 'text' && candidate.source !== 'props.label',
	);
	expect(rest).toEqual([]);
	expect(update?.graphNodeId).toMatch(/^computed:templateExpression:/);
	expect(derive(result, update?.graphNodeId, values)).toEqual(expected);
});

test('a state alone in parentheses is followed as the state itself, with no derive', async () => {
	const result = await compile(`<p onClick={() => count++}>{((mode))}</p>`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const updates = result.protocolView.domUpdates.filter(
		(candidate) => candidate.target?.kind === 'text' && candidate.source !== 'props.label',
	);
	expect(updates.map((update) => update.graphNodeId)).toEqual(['state:mode']);
});

test.each([
	'(error as Error).message',
	'(error satisfies Error).message',
	'error!.message',
	'(error).message',
	'(error as Error).message.trim()',
	'String(error)',
])('a caught error written %s in a closed @if is not worked out outside its @catch', async (shown) => {
	const result = await compile(`<main onClick={() => count++}>@if (count) {
		@try { <p>{mode}</p> } @pending { <i>w</i> } @catch (error) { <b>{${shown}}</b> }
	}</main>`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	expect(result.semanticGraph.graphBindings.filter((binding) => binding.kind === 'computed')).toEqual([]);
});

test.each([
	['{(names as string[]).length}', ['state:names']],
	['{(names as string[]).length} of {(mode as string).length}', ['state:names', 'state:mode']],
])('the text %s in an @if updates as one, with every state it reads', async (text, states) => {
	const result = await compile(`<main onClick={() => count++}>@if (count) { <b>${text}</b> }</main>`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const [shown, ...rest] = result.semanticGraph.templateReads.filter(
		(read) => read.target?.kind === 'text' && read.source !== 'props.label',
	);
	expect(rest).toEqual([]);
	const read = result.semanticGraph.graphBindings.find((binding) => binding.id === shown?.computedGraphNodeId);
	const followed = read?.dependencies?.map((dependency) => [dependency.graphNodeId, ...dependency.path].join('.'));
	expect(followed).toEqual(expect.arrayContaining(states.map((state) => `${state}.length`)));
});

const caught = (markup: string) => `@try { <p>{names}</p> } @pending { <i>w</i> } @catch (error) { ${markup} }`;

test.each([
	['text beside a state', 'names.length', (read: string) => `<b>{${read}} {count}</b>`],
	['a sum', 'names.length', (read: string) => `<b>{${read} + count}</b>`],
	['an attribute', 'names.length', (read: string) => `<b title={\`\${${read}} \${count}\`}>x</b>`],
	['a child prop', 'names.length', (read: string) => `<Badge label={${read} + count} />`],
	['a list', 'names.length', (read: string) => `<ul>@for (const at of [${read}, count]; key at) { <li>{at}</li> }</ul>`],
	['a filtered list', 'names.length', (read: string) => `<ul>@for (const at of ${read}.toString().slice(count); key at) { <li>{at}</li> }</ul>`],
	['a caught error beside a state', 'error.message', (read: string) => caught(`<b>{${read}} (try {count})</b>`)],
	['a caught error added to a state', 'error.message', (read: string) => caught(`<b>{${read} + count}</b>`)],
	['a caught error in a child prop', 'error.message', (read: string) => caught(`<Badge label={\`Failed: \${${read}}\`} />`)],
	['a field the browser never gets', 'error.code', (read: string) => caught(`<b>{${read}} {count}</b>`)],
])('%s follows the same values whether its name is wrapped or not', async (_name, read, write) => {
	const facts = async (written: string) => {
		const { semanticGraph, symbolModules } = await compile(`<main onClick={() => count++}>${write(written)}</main>`);
		return {
			codes: [...semanticGraph.diagnostics, ...symbolModules.diagnostics].map((diagnostic) => diagnostic.code),
			follows: semanticGraph.graphBindings
				.filter((binding) => binding.kind === 'computed')
				.map((binding) => binding.dependencies?.map((dependency) => dependency.graphNodeId)),
		};
	};
	const [name, member] = read.split('.');
	const plain = await facts(read);
	expect(await facts(`(${name}).${member}`)).toEqual(plain);
	expect(await facts(`(${name} as any).${member}`)).toEqual(plain);
});

test('text with two grouped names updates as one', async () => {
	const result = await compile(`<p onClick={() => count++}>{(names).length} of {(mode).length}</p>`);
	const updates = result.protocolView.domUpdates.filter(
		(candidate) => candidate.target?.kind === 'text' && candidate.source !== 'props.label',
	);
	expect(updates).toHaveLength(1);
	expect(derive(result, updates[0]?.graphNodeId, { names: ['a'], mode: 'day' })).toBe('1 of 3');
});

test('a grouped attribute value and a grouped child prop are kept current too', async () => {
	const result = await compile(`<section onClick={() => count++}>
		<p title={(count > 1 ? 'many' : 'few') + ' items'}>x</p>
		<Badge label={(mode === 'x' ? 'on' : 'off') + count} />
	</section>`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const title = result.protocolView.domUpdates.find(
		(candidate) => candidate.target?.kind === 'attribute',
	);
	expect(derive(result, title?.graphNodeId, { count: 3 })).toBe('many items');
	const label = result.semanticGraph.componentEdges[0]?.props.find(
		(prop) => prop.name === 'label',
	);
	expect(label).toMatchObject({ kind: 'graph-reference', graphBindingKind: 'computed' });
	expect(
		derive(result, label && 'graphNodeId' in label ? label.graphNodeId : undefined, {
			mode: 'x',
			count: 5,
		}),
	).toBe('on5');
});
