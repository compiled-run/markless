import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/compile-module.ts';

type Run = (context: Record<string, unknown>) => unknown;

/** The handler a page's button gets, run on an event: what it told `heard`. */
async function pressed(declaration: string, handler: string, markup = (on: string) => `<button onClick={${on}}>press</button>`) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { state } from '@markless/core';

const PREFIX = 'pressed ';
${declaration}

export default function Page() @{
	let shown = state('none');

	<main>${markup(handler)}<output>{shown}</output></main>
}`,
		symbols: [],
	});
	expect(result.semanticGraph.diagnostics).toEqual([]);
	expect(result.symbolModules.diagnostics ?? []).toEqual([]);
	const module = result.symbolModules.modules.findLast((candidate) => candidate.kind === 'event-handler')!;
	const body = module.source
		.replace(/^import .*$/gm, '')
		.replace(/export (?=(?:async )?function)/, 'return ');
	const run = new Function(body)() as Run;
	const heard: unknown[] = [];
	(globalThis as { heard?: (value: unknown) => void }).heard = (value) => heard.push(value);
	await run({
		graph: { read: () => undefined, write: () => undefined },
		event: { type: 'click', defaultPrevented: false, preventDefault() {} },
	});
	return heard;
}

test.each([
	['a const arrow', 'const say = (event: Event) => heard(PREFIX + event.type);'],
	['a const arrow with a block', 'const say = (event: Event) => { heard(PREFIX + event.type); };'],
	['a const function expression', 'const say = function (event: Event) { heard(PREFIX + event.type); };'],
	['a function declaration', 'function say(event: Event) { heard(PREFIX + event.type); }'],
	['an async function', 'const say = async (event: Event) => { await null; heard(PREFIX + event.type); };'],
	['a pattern', 'const say = (event: Event) => { const { type } = event; heard(PREFIX + type); };'],
	['another name for it', 'const tell = (event: Event) => heard(PREFIX + event.type);\nconst say = tell;'],
	['one that calls another', 'const tell = (text: string) => heard(PREFIX + text);\nconst say = (event: Event) => tell(event.type);'],
])('a handler passed by its name runs when it is a module function: %s', async (_, declaration) => {
	expect(await pressed(declaration, 'say')).toEqual(['pressed click']);
});

test('its body reads the names of the module, whatever the component calls its own', async () => {
	expect(await pressed('let shown = 1;\nfunction say() { shown = shown + 1; heard(shown); }', 'say')).toEqual([2]);
});

test('a component given one through a name of its own body calls it', async () => {
	const { semanticGraph } = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { state } from '@markless/core';
let open = 0;
function say(event: Event) { open += 1; }
function Press({ onClick }) @{ <button onClick={onClick}>press</button> }
export default function Page() @{
	let open = state(false);
	const mine = say;
	<main><Press onClick={mine} />{String(open)}</main>
}`,
		symbols: [],
	});
	const [prop] = semanticGraph.componentEdges[0]!.props;
	expect(prop).toMatchObject({ kind: 'callback', source: '(marklessArg0) => say(marklessArg0)' });
});

test('in a list row too', async () => {
	const row = (on: string) => `@for (const item of [{ id: 1 }, { id: 2 }]; key item.id) { <button onClick={${on}}>{String(item.id)}</button> }`;
	expect(await pressed('const say = (event: Event) => heard(PREFIX + event.type);', 'say', row)).toEqual(['pressed click']);
});
