import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function collectionDependencies(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Pane.tsrx', source, symbols: [] });
	const repeat = result.semanticGraph.keyedRepeats[0]!;
	return result.protocolState.computed
		.find((computed) => computed.graphNodeId === repeat.collectionGraphNodeId)
		?.dependencies?.map((dependency) => dependency.graphNodeId)
		.sort();
}

test('a list keyed by an input reads it beside the async value its row components are handed', async () => {
	expect(
		await collectionDependencies(`
import { computed, state } from '@markless/core';
function Editor({ subject, doc }: { subject: string; doc: { body: string } }) @{
	<p>{subject} {doc.body}</p>
}
export function Pane() @{
	let docId = state('a');
	const doc = computed(async () => ({ body: 'Body of ' + docId }));
	<section>@try { <div>@for (const id of [docId]; key id) { <Editor subject={id} doc={doc} /> }</div> } @pending { <p>Loading</p> }</section>
}
`),
	).toEqual(['computed:doc', 'state:docId']);
});

test('an async value the rows are handed that does not read the list input is not paired', async () => {
	expect(
		await collectionDependencies(`
import { computed, state } from '@markless/core';
function Card({ label, theme }: { label: string; theme: { tone: string } }) @{
	<i>{label} {theme.tone}</i>
}
export function Pane() @{
	let tag = state('x');
	let mode = state('dark');
	const theme = computed(async () => ({ tone: mode }));
	<section>@try { <div>@for (const label of [tag]; key label) { <Card label={label} theme={theme} /> }</div> } @pending { <p>Loading</p> }</section>
}
`),
	).toEqual(['state:tag']);
});

test('a value fetched from the list itself is not paired, so no cycle is made', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Pane.tsrx',
		source: `
import { computed, state } from '@markless/core';
function Editor({ subject, doc }: { subject: string; doc: { body: string } }) @{
	<p>{subject} {doc.body}</p>
}
export function Pane() @{
	let docId = state('a');
	const ids = computed(() => [docId]);
	const doc = computed(async () => ({ body: 'Body of ' + ids[0] }));
	<section>@try { <div>@for (const id of ids; key id) { <Editor subject={id} doc={doc} /> }</div> } @pending { <p>Loading</p> }</section>
}
`,
		symbols: [],
	});
	expect(result.semanticGraph.diagnostics.filter((diagnostic) => diagnostic.severity === 'error').map((diagnostic) => diagnostic.code)).toEqual([]);
});

test('two pairings that would close a cycle between them are not both made', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Pane.tsrx',
		source: `
import { computed, state } from '@markless/core';
function Card({ id, value }: { id: string; value: { text: string } }) @{
	<p>{id} {value.text}</p>
}
export function Pane() @{
	let docId = state('a');
	const left = computed(() => [docId]);
	const right = computed(() => [docId]);
	const fromRight = computed(async () => ({ text: 'r ' + right[0] }));
	const fromLeft = computed(async () => ({ text: 'l ' + left[0] }));
	<section>@try { <div>
		<ul>@for (const id of left; key id) { <Card id={id} value={fromRight} /> }</ul>
		<ol>@for (const id of right; key id) { <Card id={id} value={fromLeft} /> }</ol>
	</div> } @pending { <p>Loading</p> }</section>
}
`,
		symbols: [],
	});
	expect(result.semanticGraph.diagnostics.filter((diagnostic) => diagnostic.severity === 'error').map((diagnostic) => diagnostic.code)).toEqual([]);
});

test('a row component handed an async value reads it through a sync computed whose value is the answer', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Pane.tsrx',
		source: `
import { computed, state } from '@markless/core';
function Editor({ doc }: { doc: { body: string } }) @{
	<p>{doc.body}</p>
}
export function Pane() @{
	let docId = state('a');
	const doc = computed(async () => ({ body: 'Body of ' + docId }));
	<section><Editor doc={doc} />@try { <div>@for (const id of [docId]; key id) { <Editor doc={doc} /> }</div> } @pending { <p>Loading</p> }</section>
}
`,
		symbols: [],
	});
	const [outside, inRow] = result.semanticGraph.componentEdges.map((edge) => edge.props.find((prop) => prop.name === 'doc'));
	expect(outside).toMatchObject({ kind: 'graph-reference', graphNodeId: 'computed:doc' });
	const routed = result.semanticGraph.graphBindings.find((binding) => binding.id === (inRow as { graphNodeId?: string }).graphNodeId);
	expect(routed).toMatchObject({ kind: 'computed', async: false, dependencies: [expect.objectContaining({ graphNodeId: 'computed:doc' })] });
});

test('a route is named apart from an authored binding of the same name', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Pane.tsrx',
		source: `
import { computed, state } from '@markless/core';
function Editor({ doc }: { doc: { body: string } }) @{
	<p>{doc.body}</p>
}
export function Pane() @{
	let marklessRowProp1 = state(['a']);
	const doc = computed(async () => ({ body: 'Body of ' + marklessRowProp1[0] }));
	<section>@try { <div>@for (const id of marklessRowProp1; key id) { <Editor doc={doc} /> }</div> } @pending { <p>Loading</p> }</section>
}
`,
		symbols: [],
	});
	const routes = result.semanticGraph.graphBindings.filter((binding) => binding.id.startsWith('computed:rowProp:'));
	expect(routes).toHaveLength(1);
	expect(routes[0]!.name).not.toBe('marklessRowProp1');
	expect(result.semanticGraph.graphBindings.filter((binding) => binding.name === 'marklessRowProp1').map((binding) => binding.kind)).toEqual(['state']);
});
