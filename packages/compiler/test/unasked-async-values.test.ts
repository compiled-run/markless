import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function refused(markup: string, body = '') {
	const source = `import { computed, state } from '@markless/core';
import { load } from './load.ts';
import { Total } from './total.tsrx';
export default function Page() @{
	const visits = computed(async () => load());
	let copied = state(0);
	let open = state(false);
	${body}
	<main>${markup}</main>
}
`;
	const result = await compileTsrxModule({ filename: 'src/Page.tsrx', source, symbols: [] });
	expect(result.semanticGraph.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	return result.symbolModules.diagnostics
		.filter((diagnostic) => diagnostic.code === 'MARKLESS_ASYNC_BOUNDARY_REQUIRED')
		.map((diagnostic) => [
			diagnostic.message,
			source.slice(diagnostic.primarySpan!.start, diagnostic.primarySpan!.end),
		]);
}

const shown = '@try { <p>{visits}</p> } @pending { <p>Loading</p> }';
const copy = '<button onClick={() => (copied = visits)}>{copied}</button>';
const propMessage =
	'<Total> gets async value "visits" in its "visits" prop, but no @try in this file shows it, so the prop is empty.';
const handlerMessage =
	'An event handler reads async value "visits", but no @try in this file shows it, so it never loads and the handler reads undefined.';

test('an async value handed to a child outside @try stops the build when nothing shows it', async () => {
	const [[message, source], ...rest] = await refused('<Total visits={visits} />');
	expect(message).toBe(propMessage);
	expect(source).toContain('visits');
	expect(rest).toEqual([]);
});

test.each([
	['a handler', copy, ''],
	['a handler after an await', '<button onClick={async () => { await load(); copied = visits; }}>{copied}</button>', ''],
	['a callback prop', '<Total onCopy={() => (copied = visits)} />', ''],
	['a handler, through a computed', '<button onClick={() => (copied = twice)}>{copied}</button>', 'const twice = computed(() => visits * 2);'],
	['a handler beside a @try showing another value', `${copy} @try { <p>{other}</p> } @pending { <p>Loading</p> }`, 'const other = computed(async () => load());'],
])('an async value read only in %s stops the build', async (_name, markup, body) => {
	expect((await refused(markup, body)).map(([message]) => message)).toEqual([handlerMessage]);
});

test.each([
	['a child handed a value a @try beside it shows', `<Total visits={visits} /> ${shown}`, ''],
	['a child inside @try', '@try { <Total visits={visits} /> } @pending { <p>Loading</p> }', ''],
	['a handler beside the @try', `${copy} ${shown}`, ''],
	['a handler inside the @try', `@try { <button onClick={() => (copied = visits)}>{visits}</button> } @pending { <p>Loading</p> }`, ''],
	['a handler over a value a computed shows', `${copy} @try { <p>{twice}</p> } @pending { <p>Loading</p> }`, 'const twice = computed(() => visits * 2);'],
	['a handler over a value another async value reads', `${copy} @try { <p>{next}</p> } @pending { <p>Loading</p> }`, 'const next = computed(async () => load(visits));'],
	['a handler over a value two reads share a @try with', `${copy} @try { <p>{visits} {other}</p> } @pending { <p>Loading</p> }`, 'const other = computed(async () => load());'],
	['a handler over a value an @if tests', `${copy} @try { @if (visits > 0) { <p>some</p> } } @pending { <p>Loading</p> }`, ''],
	['a handler over a list', `${copy} @try { <ul>@for (const row of visits; key row) { <li>{row}</li> }</ul> } @pending { <p>Loading</p> }`, ''],
	['a handler over a value a closed @if shows', `<button onClick={() => (open = !open)}>Open</button> ${copy} @if (open) { ${shown} }`, ''],
])('%s builds', async (_name, markup, body) => {
	expect(await refused(markup, body)).toEqual([]);
});
