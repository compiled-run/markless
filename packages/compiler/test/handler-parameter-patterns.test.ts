import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/compile-module.ts';

type Run = (context: Record<string, unknown>) => unknown;

/** The last module of this kind: the markup under test follows `Picker`. */
async function lastModule(markup: string, kind: string): Promise<Run> {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { state } from '@markless/core';

const LIMIT = 3;

function Picker({ onPick }: { readonly onPick: (pick: any) => void }) @{
	<button onClick={() => onPick({ id: 'x' })}>pick</button>
}

export default function Page() @{
	let said = state('none');
	const named = ({ type }: Event) => (said = 'named ' + type);

	<main>${markup}</main>
}`,
		symbols: [],
	});
	expect(result.symbolModules.diagnostics ?? []).toEqual([]);
	const module = result.symbolModules.modules.findLast((candidate) => candidate.kind === kind)!;
	const body = module.source
		.replace(/^import .*$/gm, '')
		.replace(/export (?=(?:async )?function)/, 'return ');
	return new Function(body)() as Run;
}

const graph = () => {
	const written: unknown[] = [];
	return {
		written,
		graph: {
			read: () => 'state',
			write: ({ value }: { readonly value: unknown }) => written.push(value),
		},
	};
};

test.each([
	['an object pattern', '({ type }) => (said = type)', 'click'],
	['a renamed field', '({ type: kind }) => { said = kind; }', 'click'],
	['a nested pattern', '({ target: { id } }: any) => (said = id)', 'save'],
	['a rest in a pattern', '({ type, ...others }: any) => (said = others.target.id)', 'save'],
	['a default from state', '({ missing = said }: any) => (said = missing)', 'state'],
	['a default from the module', '({ missing = LIMIT }: any) => (said = missing)', 3],
	['a default for the whole event', "(event: any = { type: 'none' }) => (said = event.type)", 'click'],
	['a rest parameter', '(...all: any[]) => (said = all.length + all[0].type)', '1click'],
	['a pattern before a name', '({ type }: any, second?: any) => (said = type + second)', 'clickundefined'],
	['an async handler', 'async ({ type }) => { said = type; }', 'click'],
	['a function expression', 'function ({ type }) { said = type; }', 'click'],
	['a handler declared in the body', 'named', 'named click'],
])('an event handler binds %s', async (_, handler, expected) => {
	const run = await lastModule(`<b onClick={${handler}}>press</b>`, 'event-handler');
	const { written, graph: page } = graph();
	await run({ graph: page, event: { type: 'click', target: { id: 'save' } } });
	expect(written).toEqual([expected]);
});

test('an attach that writes state binds a pattern to its element', async () => {
	const run = await lastModule('<i attach={({ id }) => { said = id; }}>a</i>', 'behavior');
	const { written, graph: page } = graph();
	run({ graph: page, element: { id: 'mark' }, event: { id: 'event' } });
	expect(written).toEqual(['mark']);
});

test('an update moment binds a pattern beside its snapshot', async () => {
	const seen: unknown[] = [];
	(globalThis as { seen?: unknown[] }).seen = seen;
	const run = await lastModule(
		'<i onBeforeUpdate={({ id }: any, before: any) => { (globalThis as any).seen.push(id, before); }}>{said}</i>',
		'event-handler',
	);
	run({ graph: graph().graph, args: [{ id: 'mark' }, 'before'] });
	delete (globalThis as { seen?: unknown[] }).seen;
	expect(seen).toEqual(['mark', 'before']);
});

test('a callback prop reads state for a default inside its pattern', async () => {
	const run = await lastModule(
		'<Picker onPick={({ at: { x = said } }: any) => (said = x)} />',
		'callback-prop',
	);
	const { written, graph: page } = graph();
	run({ graph: page, args: [{ at: {} }] });
	expect(written).toEqual(['state']);
});
