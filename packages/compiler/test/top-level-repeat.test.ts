import { PROTOCOL_CONTAINER_HOST_NODE_ID } from '@markless/serializer';
import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A keyed @for written straight into a component's template has no element of its own: as a page,
// its rows are the container's children, so the record names the container as their parent.

const topLevelRows = (loop: string) => `import { state } from '@markless/core';
export default function Board() @{
	let cards = state([{ id: 'a', title: 'A' }]);
	<>
		<h2>Cards</h2>
		${loop}
		<p>after</p>
	</>
}`;

const keyed = '@for (const card of cards; key card.id) { <article>{card.title}</article> }';

const compile = (filename: string, source: string) =>
	compileTsrxModule({ filename, source, symbols: [] });

const errors = (result: Awaited<ReturnType<typeof compile>>) =>
	result.semanticGraph.diagnostics.filter((entry) => entry.severity === 'error');

test('a top-level keyed @for records the container as its rows parent', async () => {
	const result = await compile('src/board.tsui', topLevelRows(keyed));
	expect(errors(result)).toEqual([]);
	const [repeat] = result.semanticGraph.keyedRepeats;
	expect(repeat?.parentHostNodeId).toBe(PROTOCOL_CONTAINER_HOST_NODE_ID);
	const [viewRepeat] = result.protocolView.keyedRepeats ?? [];
	expect(viewRepeat?.parentHostNodeId).toBe(PROTOCOL_CONTAINER_HOST_NODE_ID);
	expect(viewRepeat?.rowStartOffset).toBe(1);
	expect(
		result.moduleGraphInterface.render.components.find(
			(component) => component.componentName === 'Board',
		)?.containerRepeat,
	).toBe(true);
});

test('a @for inside an element keeps that element as its parent and publishes no container rows', async () => {
	const result = await compile('src/board.tsui', topLevelRows(`<section>${keyed}</section>`));
	expect(errors(result)).toEqual([]);
	expect(result.semanticGraph.keyedRepeats[0]?.parentHostNodeId).not.toBe(
		PROTOCOL_CONTAINER_HOST_NODE_ID,
	);
	expect(
		result.moduleGraphInterface.render.components.find(
			(component) => component.componentName === 'Board',
		)?.containerRepeat,
	).toBeUndefined();
});

test('a top-level @for without a key is refused the way one inside an element is', async () => {
	const result = await compile(
		'src/board.tsui',
		topLevelRows('@for (const card of cards) { <article>{card.title}</article> }'),
	);
	expect(errors(result).map((entry) => entry.code)).toContain('MARKLESS_REPEAT_KEY_REQUIRED');
});

const childRows = `export function Cards({ cards }) @{
	<>
		<li>head</li>
		@for (const card of cards; key card.id) { <li>{card.title}</li> }
	</>
}`;

const consumer = (imports: string, cards: string) => `import { state } from '@markless/core';
${imports}
${cards}
export default function Page() @{
	let cards = state([{ id: 'a', title: 'A' }]);
	<main><ul><Cards cards={cards} /></ul></main>
}`;

test('placing a component with top-level rows inside another component is refused by name', async () => {
	const local = await compile('src/page.tsui', consumer('', childRows));
	const [imported] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/cards.tsui', source: childRows, importSource: './cards.tsui' },
	]);
	const remote = await compileTsrxModule({
		filename: 'src/page.tsui',
		source: consumer("import { Cards } from './cards.tsui';", ''),
		symbols: [],
		importedModuleInterfaces: { './cards.tsui': imported!.moduleGraphInterface },
	});
	for (const result of [local, remote]) {
		const refusals = errors(result).filter(
			(entry) => entry.code === 'MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT',
		);
		expect(refusals).toHaveLength(1);
		expect(refusals[0]?.message).toContain('<Cards>');
		expect(refusals[0]?.primarySpan).toBeDefined();
	}
});

const listSource = (module: string, body: string, list: string) => `
import { state } from '@markless/core';
${module}
export default function Days() @{
	${body}
	<ul>@for (const day of ${list}) { <li>{day}</li> }</ul>
}
`;
const keyMessage = async (module: string, body: string, list: string) =>
	errors(await compile('src/days.tsui', listSource(module, body, list))).find((entry) => entry.code === 'MARKLESS_REPEAT_KEY_REQUIRED')?.message;

test.each([
	['a constant of the file', "const days = ['Mon'];", '', 'days'],
	['a constant of the component', '', "const days = ['Mon'];", 'days'],
	['a list written in place', '', '', '[1, 2, 3]'],
	['an imported list', "import { days } from './days.ts';", '', 'days'],
])('a @for without a key over %s is not called reactive', async (_name, module, body, list) => {
	const message = await keyMessage(module, body, list);
	expect(message).toContain('has no key');
	expect(message).not.toContain('reactive');
});

test('a @for without a key over state says that the state changes', async () => {
	expect(await keyMessage('', "let days = state(['Mon']);", 'days')).toContain('repeats reactive state');
});
