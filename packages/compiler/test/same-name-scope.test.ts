import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { resolveBoundaryRunners } from '../src/passes/public-render/boundary-runner.ts';

// The child is declared first, so an unscoped lookup by name would find the child's binding instead of the page's.

async function compile(source: string) {
	const result = await compileTsrxModule({ filename: 'src/page.tsui', symbols: [], source });
	return {
		graph: result.semanticGraph,
		errors: [
			...result.semanticGraph.diagnostics,
			...result.captureAnalysis.diagnostics,
			...result.publicRenderPlan.diagnostics,
			...result.publicRenderModule.diagnostics,
			...result.symbolModules.diagnostics,
		].filter((diagnostic) => diagnostic.severity === 'error'),
	};
}

test('a @for over page state reads that state, not a same-file child prop of the same name', async () => {
	const { graph, errors } = await compile(`import { state } from '@markless/core';

function Chip({ entries }: { entries: string }) @{
	<em>{entries}</em>
}

export default function Page() @{
	let entries = state(['a', 'b']);

	<main>
		<button onClick={() => (entries = [...entries, 'c'])}>Add</button>
		<ul>
			@for (const entry of entries; key entry) {
				<li>{entry}</li>
			}
		</ul>
		<Chip entries="x" />
	</main>
}
`);
	expect(errors).toEqual([]);
	expect(graph.keyedRepeats.map((repeat) => repeat.collectionGraphNodeId)).toEqual([
		'state:entries',
	]);
});

test('a constant @for row reading a page const stays off the graph when a same-file child has a prop of that name', async () => {
	const { graph, errors } = await compile(`function Badge({ mark }: { mark: string }) @{
	<b>{mark}</b>
}

const ROWS = ['a', 'b'];

export default function Page() @{
	const mark = 'm' + '#';

	<main>
		<ul>
			@for (const row of ROWS; key row) {
				<li data-mark={mark}>{row}</li>
			}
		</ul>
		<Badge mark="x" />
	</main>
}
`);
	expect(errors).toEqual([]);
	expect(graph.keyedRepeats.map((repeat) => repeat.collectionGraphNodeId ?? null)).toEqual([null]);
});

test("a handler's sync policy reads page state, not a same-file child prop of the same name", async () => {
	const { graph, errors } = await compile(`import { state } from '@markless/core';

function Lamp({ held }: { held: boolean }) @{
	<i>{held ? 'held' : 'free'}</i>
}

export default function Page() @{
	let held = state(true);
	let other = state(false);

	<main>
		<a href="#onward" onClick={(event) => { if (held) event.preventDefault(); }}>Onward</a>
		<a href="#back" onClick={(event) => { if (held === true) event.preventDefault(); }}>Back</a>
		<Lamp held={other} />
	</main>
}
`);
	expect(errors).toEqual([]);
	const conditions = graph.events.flatMap((event) =>
		event.syncPolicy && 'when' in event.syncPolicy ? [event.syncPolicy.when] : [],
	);
	expect(conditions).toEqual([
		{ type: 'graph-truthy', graphNodeId: 'state:held', path: [] },
		{ type: 'graph-truthy', graphNodeId: 'state:held', path: [], equals: true },
	]);
});

test('two same-file components with an async value of one name each settle their @try on their own', async () => {
	const { graph, errors } = await compile(`import { computed } from '@markless/core';
import { load } from './api.ts';

function Inbox() @{
	const data = computed(async () => await load('inbox'));

	<p>@try { <span>{data.name}</span> } @pending { <i>wait</i> }</p>
}

function Outbox() @{
	const data = computed(async () => await load('outbox'));

	<p>@try { <span>{data.name}</span> } @pending { <i>wait</i> }</p>
}

export default function Page() @{
	<main><Inbox /><Outbox /></main>
}
`);
	expect(errors).toEqual([]);
	const runners = resolveBoundaryRunners(graph);
	expect(
		graph.asyncBoundaries.map((boundary) => [
			boundary.componentName,
			runners.get(boundary.id)?.runnerGraphNodeId,
		]),
	).toEqual([
		['Inbox', 'computed:Inbox.data'],
		['Outbox', 'computed:Outbox.data'],
	]);
});

const DECLARED = {
	function: ['', 'function held() { return true; }', "{held() ? 'yes' : 'no'}"],
	arrow: ['', 'const held = () => true;', "{held() ? 'yes' : 'no'}"],
	computed: ['', 'const held = computed(() => count > 1);', "{held ? 'yes' : 'no'}"],
	state: ['', 'let held = state(true);', "{held ? 'yes' : 'no'}"],
	prop: ['{ held }: { held: boolean }', '', "{held ? 'yes' : 'no'}"],
} as const;
type Declared = keyof typeof DECLARED;

const component = (name: string, declared: Declared) => {
	const [props, declaration, text] = DECLARED[declared];
	return `export function ${name}(${props}) @{
	let count = state(0);
	${declaration}
	<section>
		<p>${text}</p>
		<button onClick={() => { count = count + 1;${declared === 'state' ? ' held = false;' : ''} }}>{count}</button>
	</section>
}
`;
};

for (const own of ['function', 'arrow'] as const)
	for (const other of ['computed', 'state', 'prop'] as const)
		for (const order of [[own, other], [other, own]] as const)
			test(`a ${order[0]} in one component and a ${order[1]} of that name in the next both build`, async () => {
				const { errors } = await compile(
					`import { computed, state } from '@markless/core';\n${component('First', order[0])}${component('Second', order[1])}`,
				);
				expect(errors).toEqual([]);
			});

test('a component is still refused its own local that cannot wait for a press', async () => {
	const result = await compileTsrxModule({
		filename: 'src/page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
export function First() @{
	const held = 'text';
	<p>{held}</p>
}
export function Second() @{
	let count = state(0);
	const held = new WeakMap();
	<button onClick={(event) => { count = held.has(event) ? 1 : 2; }}>{count}</button>
}
`,
	});
	expect(result.captureAnalysis.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
		'MARKLESS_EVENT_HANDLER_EMIT_UNSUPPORTED',
	]);
});
