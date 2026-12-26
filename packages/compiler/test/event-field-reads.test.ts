import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// Which form field properties a handler reads or writes is a build fact: an event record without it costs a page nothing.

const compile = (markup: string, setup = '') =>
	compileTsrxModule({
		filename: 'src/Field.tsui',
		source: `import { computed, element, state } from '@markless/core';
export function App() @{
	let text = state('');
	let last = state('');
	const log = (value: unknown) => console.log(value);
	const field = element<HTMLInputElement>();
	${setup}
	<main>${markup}</main>
}`,
		symbols: [],
	});

const reads = async (markup: string, setup?: string) =>
	(await compile(markup, setup)).protocolView.events.map(
		(event) => (event as { fieldReads?: ReadonlyArray<string> }).fieldReads ?? [],
	);

test.each([
	['event.target', `<input onInput={(event) => log(event.target.value)} />`, ['value']],
	[
		'event.currentTarget',
		`<input onInput={(event) => log(event.currentTarget.value)} />`,
		['value'],
	],
	['a renamed event', `<input onKeyDown={(e) => log(e.target.value)} />`, ['value']],
	[
		'a cast',
		`<input onInput={(event) => log((event.target as HTMLInputElement).value)} />`,
		['value'],
	],
	[
		'a local that holds the field',
		`<input onInput={(event) => { const box = event.target; log(box.value); }} />`,
		['value'],
	],
	[
		'destructuring in the body',
		`<input onInput={(event) => { const { value } = event.currentTarget; log(value); }} />`,
		['value'],
	],
	['a string key', `<input onInput={(event) => log(event.target['value'])} />`, ['value']],
	[
		'a checkbox',
		`<input type="checkbox" onChange={(event) => log(event.target.checked)} />`,
		['checked'],
	],
	[
		'a select',
		`<select onChange={(event) => log(event.target.selectedIndex)}><option>a</option></select>`,
		['selectedIndex'],
	],
	['a write', `<input onKeyDown={(event) => { event.currentTarget.value = ''; }} />`, ['value']],
	[
		'an element() handle',
		`<input el={field} onKeyDown={() => { field.value = ''; }} />`,
		['value'],
	],
	[
		'an event handed to a helper',
		`<input onInput={(event) => log(event)} />`,
		['checked', 'value'],
	],
	[
		'a write to the state the field shows',
		`<input value={text} onKeyDown={() => { text = ''; }} />`,
		['value'],
	],
])('%s is found', async (_, markup, expected) => {
	expect(await reads(markup)).toEqual([expected]);
});

test.each([
	['clears the state the field shows', `const send = () => { const sent = text; text = ''; log(sent); };`, 'send()', ['value']],
	['clears it through another function', `function send() { clear(); }\nfunction clear() { text = ''; }`, 'send()', ['value']],
	['clears the field by its element() handle', `const send = () => { field.value = ''; };`, 'send()', ['value']],
	['reads the event it is given', `const send = (from) => log(from.currentTarget.value);`, 'send(event)', ['value']],
	['reads the field it is given', `const send = (now, { value }) => log(value);`, 'send(1, event.currentTarget)', ['value']],
	['calls itself', `const send = () => { if (last) send(); text = ''; };`, 'send()', ['value']],
	['touches no field', `const send = (from) => { last = from.key; };`, 'send(event)', []],
])('Enter calling a function that %s', async (_, setup, call, expected) => {
	const markup = `<input el={field} value={text} onKeyDown={(event) => { if (event.key === 'Enter') ${call}; }} />`;
	expect(await reads(markup, setup)).toEqual([expected]);
});

test.each([
	[
		'a form submitted',
		`<form onSubmit={(event) => log(event.target.value)}><button>go</button></form>`,
	],
	['the pressed key', `<input onKeyDown={(event) => log(event.key)} />`],
	['a click', `<button onClick={(event) => log(event.currentTarget.id)}>go</button>`],
	['a write to other state', `<input value={text} onKeyDown={() => { last = 'x'; }} />`],
	[
		'a value of something else',
		`<input onInput={() => { const row = { value: 1 }; log(row.value); }} />`,
	],
	[
		'another variable called event',
		`<button onClick={() => { const event = { target: { value: 1 } }; log(event.target.value); }}>go</button>`,
	],
])('%s is not a field reading', async (_, markup) => {
	expect(await reads(markup)).toEqual([[]]);
});

const typing = '<input value={text} onInput={(event) => { text = event.target.value; }} />';
test.each([
	['copies the field', typing, '', false],
	['copies it by its element() handle', `<input el={field} value={text} onInput={() => (text = field?.value ?? '')} />`, '', false],
	['changes it on the way', '<input value={text} onInput={(event) => { const { value } = event.target; text = value.trim(); last = value; }} />', '', false],
	['writes what a computed is made of', '<input value={shown} onInput={(event) => { text = event.target.value; }} />', 'const shown = computed(() => text + last);', false],
	['writes a state no field shows', '<input onInput={async (event) => { await 0; last = event.target.value; }} />', '', false],
	['is not the only one that writes it', `${typing}<button onClick={() => { text = ''; }}>clear</button>`, '', false],
	['writes what a row shows', `@for (const row of rows; key row) { <input type="checkbox" checked={picked.includes(row)} onChange={(event) => (picked = event.target.checked ? [...picked, row] : picked.filter((id) => id !== row))} /> }`, `let rows = state(['a']); let picked = state([] as string[]);`, false],
	['writes a row at times', `@for (const row of rows; key row.id) { <input type="checkbox" checked={row.on} onChange={(event) => { if (last) row.on = event.target.checked; }} /> }`, `let rows = state([{ id: 1, on: false }]);`, true],
	['is heard with one that hands its event to an import', `<input value={text} onInput={(event) => { text = event.target.value; }} onKeyDown={(event) => log(event, 1)} />`, '', false],
	['is heard with one that calls a function that waits', `<input value={text} onInput={(event) => { text = event.target.value; }} onKeyDown={() => wait()} />`, 'const wait = async () => { await 0; };', true],
	['writes at times', '<input value={text} onInput={(event) => { if (last) text = event.target.value; }} />', '', true],
	['may leave before it writes', '<input value={text} onInput={(event) => { if (last) return; text = event.target.value; }} />', '', true],
	['writes in a call it makes', `<input value={text} onKeyDown={(event) => { if (event.key === 'Enter') clear(); }} />`, `const clear = () => { text = ''; };`, true],
	['waits first', '<input value={text} onInput={async (event) => { await 0; text = event.target.value; }} />', '', true],
	['is heard with one that waits', `<form onInput={async () => { await 0; }}>${typing}</form>`, '', true],
	['is beside a spread', '<input {...rest} value={text} onInput={(event) => { text = event.target.value; }} />', 'const rest = { title: last };', true],
	['is written around the field', '<label onInput={(event) => { text = event.target.value; }}><input value={text} /></label>', '', true],
])('a handler notes its writes unless its own run always makes them: one that %s', async (_, markup, setup, noted) => {
	const modules = JSON.stringify((await compile(markup, setup)).symbolModules);
	expect(modules).toContain('marklessFieldAtEvent');
	expect(modules.includes('field-writes')).toBe(noted);
});

test('only a handler that reads its field is compiled to run with it as it was', async () => {
	const symbols = async (markup: string) => JSON.stringify((await compile(markup)).symbolModules);
	expect(await symbols(`<input onInput={(event) => log(event.target.value)} />`)).toContain(
		'marklessFieldAtEvent',
	);
	expect(await symbols(`<input onKeyDown={(event) => log(event.key)} />`)).not.toContain(
		'marklessFieldAtEvent',
	);
});
