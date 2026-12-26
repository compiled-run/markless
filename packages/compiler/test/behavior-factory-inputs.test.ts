import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import {
	componentDeriveGraphNodeIds,
	payloadServedComputedGraphNodeIds,
} from '../src/passes/public-render/derive-set.ts';

// A behavior gets its factory's arguments when it starts after resume, before anything they read is written,
// so each argument is a graph read whose value the page carries.

async function compile(filename: string, source: string) {
	const result = await compileTsrxModule({ filename, source, symbols: [] });
	return { result, input: { ...result, source: { filename, source } } };
}

const page = `import { computed, state } from '@markless/core';
import { mark } from './behave.ts';

export default function Page() @{
	let size = state(4);
	const twice = computed(() => size * 2);
	<main>
		<span attach={mark(twice)}>a</span>
		<span attach={mark(size + 1)}>b</span>
		<span attach={mark([size, twice])}>c</span>
	</main>
}`;

test('a computed, an expression or a literal built from graph values is a graph read the page serves', async () => {
	const { result, input } = await compile('src/page.tsui', page);
	const reads = result.protocolView.behaviors.map((behavior) =>
		(behavior.inputGraphReads ?? []).map((read) => read.graphNodeId),
	);
	expect(reads[0]).toEqual(['computed:twice']);
	expect(reads[1]).toEqual([expect.stringMatching(/^computed:templateExpression:/)]);
	expect(reads[2]).toEqual([expect.stringMatching(/^computed:templateExpression:/)]);
	const served = payloadServedComputedGraphNodeIds(input, 'Page');
	for (const [id] of reads) expect(served).toContain(id);
});

test("an expression over a component's props is derived by the component's own render", async () => {
	const { result, input } = await compile(
		'src/badge.tsui',
		`import { mark } from './behave.ts';

export function Badge({ label }: { label?: string | null }) @{
	<span attach={mark(label ?? 'none')}>x</span>
}`,
	);
	const [read] = result.protocolView.behaviors[0]!.inputGraphReads ?? [];
	expect(read?.graphNodeId).toMatch(/^computed:templateExpression:/);
	expect(componentDeriveGraphNodeIds(input, 'Badge')).toContain(read!.graphNodeId);
});

test('a state or prop argument stays a plain read and a literal stays a served value', async () => {
	const { result } = await compile(
		'src/plain.tsui',
		`import { state } from '@markless/core';
import { mark } from './behave.ts';

export default function Plain() @{
	let size = state(4);
	<span attach={mark(size, 'teal')}>x</span>
}`,
	);
	const [behavior] = result.protocolView.behaviors;
	expect(behavior?.inputGraphReads).toEqual([
		{ inputIndex: 0, source: 'size', graphNodeId: 'state:size', path: [] },
	]);
	expect(behavior?.inputValues).toEqual([4, 'teal']);
});

test.each<[string, unknown, string?]>([
	['{ max }', { max: 9 }],
	["{ max: max, label: 'a' }", { max: 9, label: 'a' }],
	['{ max } as const', { max: 9 }],
	['({ max } satisfies object)', { max: 9 }],
	['[max] as const', [9]],
	['opts', { max: 9 }, 'const opts = { max };'],
	['opts.max', 9, 'const opts = { max };'],
	['{ ...opts, label }', { max: 9, label: 'a' }, "const label = 'a'; const opts = { max };"],
])('an argument %s derives its value', async (argument, expected, body = '') => {
	const { result } = await compile(
		'src/literal.tsui',
		`import { state } from '@markless/core';
import { mark } from './behave.ts';

export default function Literal() @{
	let max = state(9);
	${body}
	<main><i attach={mark(${argument})}>x</i><button onClick={() => { max++; }}>+</button></main>
}`,
	);
	expect(Object.values(result).flatMap((artifact) => artifact?.diagnostics ?? [])).toEqual([]);
	const derive = result.symbolResolver.symbols.find((symbol) => symbol.kind === 'sync-computed-derive')!;
	const source = result.symbolModules.modules.find((module) => module.symbolId === derive.id)!.source;
	const run = (await import(`data:text/javascript,${encodeURIComponent(source)}`)) as Record<string, (context: unknown) => unknown>;
	const symbol = Object.values(run).find((value) => typeof value === 'function')!;
	expect(symbol({ graph: { read: () => 9 } })).toEqual(expected);
});

test('an argument several components of one file name alike is read from the component that attaches it', async () => {
	const { result } = await compile(
		'src/pair.tsui',
		`import { computed, state } from '@markless/core';
import { mark } from './behave.ts';

export function Counted() @{
	let count = state(1);
	const label = computed(() => 'n' + count);
	<p attach={mark(label)}>{label}</p>
}

export function Stored() @{
	let label = state('stored');
	<p attach={mark(label)}>{label}</p>
}

export function Given({ label }: { readonly label: string }) @{
	<p attach={mark(label)}>{label}</p>
}`,
	);
	const reads = result.protocolView.behaviors.map((behavior) => behavior.inputGraphReads?.[0]);
	expect(reads.map((read) => [read?.graphNodeId, read?.path])).toEqual([
		[expect.stringMatching(/^computed:.*label$/), []],
		[expect.stringMatching(/^state:.*label$/), []],
		['prop:props', ['label']],
	]);
	expect(result.protocolView.behaviors.map((behavior) => behavior.inputValues)).toEqual([undefined, ['stored'], undefined]);
	expect(result.protocolView.behaviors.some((behavior) => 'componentName' in behavior)).toBe(false);
});
