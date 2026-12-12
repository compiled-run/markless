import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A call the build ran ahead of time is read from its stored result in whichever module the call lands in: a
// handler's module, an attach behavior's, a computed's derive, and the browser's reader of the component body.

const SOURCE = `import { computed, state } from '@markless/core';
import { prepare } from './prepare.ts';
const LIMIT = 9;
function shape(size: number) { return { size: size * LIMIT }; }
export default function Board() @{
	let count = state(0);
	const rows = prepare(1);
	const derived = computed(() => prepare(2).total + count);
	<main>
		<p>{rows.total}</p>
		<p>{derived}</p>
		<button onClick={() => { count = prepare(3).total + shape(LIMIT).size; }}>Go</button>
		<div attach={(element: HTMLElement) => { element.textContent = String(prepare(4).total); }} />
	</main>
}`;

const CALLS = ['prepare(1)', 'prepare(2)', 'prepare(3)', 'shape(LIMIT)', 'prepare(4)'];

function compile(buildResults?: Record<string, string>) {
	return compileTsrxModule({
		filename: '/app/board.tsrx',
		buildId: 'build-results',
		resolverId: 'build-results',
		symbols: [],
		source: SOURCE,
		...(buildResults ? { buildResults } : {}),
	});
}

function readerOf(call: string) {
	return `markless:build-result/r${CALLS.indexOf(call)}`;
}

const everyCall = Object.fromEntries(CALLS.map((call) => [SOURCE.indexOf(call), readerOf(call)]));

test('each call the build ran is read from its stored result in the module it lands in', async () => {
	const compiled = await compile(everyCall);
	const modules = new Map(
		compiled.symbolModules.modules.map((module) => [module.kind, module.source]),
	);
	const code = (kind: string) =>
		modules.get(kind as never)!.replace(/export const \w+Source[^\n]*\n/g, '');
	expect(code('event-handler')).toContain(`from "${readerOf('prepare(3)')}"`);
	expect(code('event-handler')).toContain(`from "${readerOf('shape(LIMIT)')}"`);
	expect(code('event-handler')).not.toMatch(/prepare\(|shape\(/);
	expect(code('behavior')).toContain(`from "${readerOf('prepare(4)')}"`);
	expect(code('behavior')).not.toMatch(/prepare\(/);
	expect(code('sync-computed-derive')).toContain(`from "${readerOf('prepare(2)')}"`);
	expect(code('sync-computed-derive')).not.toMatch(/prepare\(/);
	const browserBody = JSON.stringify(compiled.publicRenderModule.componentDefinitions);
	expect(browserBody).toContain(readerOf('prepare(1)'));
	expect(browserBody).not.toContain('prepare(1)');
});

test('a call the build did not run, and a module with none, compile exactly as before', async () => {
	const [without, oneRun] = await Promise.all([
		compile(),
		compile({ [SOURCE.indexOf('prepare(3)')]: readerOf('prepare(3)') }),
	]);
	const handler = (compiled: typeof without) =>
		compiled.symbolModules.modules.find((module) => module.kind === 'event-handler')!.source;
	expect(handler(without)).not.toContain('markless:build-result');
	expect(handler(oneRun)).toContain('shape(LIMIT)');
	expect(oneRun.symbolModules.modules.find((module) => module.kind === 'behavior')!.source).toBe(
		without.symbolModules.modules.find((module) => module.kind === 'behavior')!.source,
	);
	expect(without.semanticGraph.buildResultCalls).toBeUndefined();
});
