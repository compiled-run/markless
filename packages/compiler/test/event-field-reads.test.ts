import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// Which form field properties a handler reads or writes is a build fact: an event record without it costs a page nothing.

const compile = (markup: string, setup = '', module = '') =>
	compileTsrxModule({
		filename: 'src/Field.tsui',
		source: `import { computed, element, shared, state } from '@markless/core';
${module}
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

const limit = 'const most = 10; let n = state(5);';
const number = (handler: string, value = 'n') => `<input type="number" value={${value}} onInput={(event) => { ${handler} }} />`;
const rows = (body: string) => `@for (const row of rows; key row.id) { <input value={row.name} onInput={(event) => { ${body} }} /> }`;
const people = `let rows = state([{ id: 1, name: 'a' }]);`;
test.each([
	['limits the number', number('n = Math.min(most, event.target.valueAsNumber);'), limit, ['n']],
	['changes the text on the way', '<input value={text} onInput={(event) => (text = event.target.value.trim())} />', '', ['text']],
	['writes what a shown computed is made of', number('n = event.target.valueAsNumber;', 'shown'), `${limit} const shown = computed(() => Math.min(most, n));`, ['n']],
	['writes what a computed of a computed is made of', number('n = event.target.valueAsNumber;', 'shown'), `${limit} const half = computed(() => n / 2); const shown = computed(() => half * 2);`, ['n']],
	['writes what the shown expression is made of', number('n = event.target.valueAsNumber;', 'Math.min(most, n)'), limit, ['n']],
	['changes the text of its row', rows('row.name = event.target.value.trim();'), people, ['rows']],
	['writes another part of the object it shows', '<input value={form.name} onInput={(event) => { form = { name: event.target.value.trim() }; }} />', `let form = state({ name: '' });`, ['form']],
	['copies the field, or clears it', `<input value={text} onInput={(event) => { text = event.target.value; if (last) text = ''; }} />`, '', ['text']],
	['adds to the text', '<input value={text} onInput={(event) => { text += event.target.value; }} />', '', ['text']],
	['copies the field', typing, '', undefined],
	['copies the text of its row', rows('row.name = event.target.value;'), people, undefined],
	['copies it as a number', number('n = Number(event.target.value);'), limit, undefined],
	['copies it through a local', '<input value={text} onInput={(event) => { const next = event.target.value; text = next; }} />', '', undefined],
	['copies it by its name', '<input value={text} onInput={(event) => { const { value } = event.currentTarget; text = value; }} />', '', undefined],
	['copies it from its element', `<input el={field} value={text} onInput={() => { text = field?.value ?? ''; }} />`, '', undefined],
	['turns its state around', '<input type="checkbox" checked={on} onChange={() => { on = !on; }} />', 'let on = state(false);', undefined],
	['stores something else when it is empty', `<input value={text} onInput={(event) => { text = event.target.value || 'none'; }} />`, '', ['text']],
	['waits before it writes', '<input value={text} onInput={async (event) => { const next = event.target.value.trim(); await 0; text = next; }} />', '', undefined],
	['keeps a draft beside what its field shows', '<input value={form.name} onInput={(event) => { form.draft = event.target.value; }} />', `let form = state({ name: '', draft: '' });`, undefined],
	['keeps a draft beside what a shown computed reads', '<input value={shown} onInput={(event) => { form.draft = event.target.value; }} />', `let form = state({ name: '', draft: '' }); const shown = computed(() => form.name.trim());`, undefined],
	['keeps a draft in its row', rows('row.draft = event.target.value;'), `let rows = state([{ id: 1, name: 'a', draft: '' }]);`, undefined],
	['writes a state its field does not show', '<input value={text} onInput={(event) => { last = event.target.value.trim(); }} />', '', undefined],
	['writes nothing', '<input value={text} onInput={(event) => log(event.target.value)} />', '', undefined],
	['answers a key', `<input value={text} onKeyDown={() => { text = ''; }} />`, '', undefined],
	['refuses a choice', `<select value={text} onChange={(event) => { if (event.target.value !== 'a') text = 'b'; }}><option>a</option></select>`, '', ['text']],
	['copies a choice', `<select value={text} onChange={(event) => { text = event.target.value; }}><option>a</option></select>`, '', undefined],
	['writes without a look at its field', `<input value={text} onInput={() => { text = 'a'; }} />`, '', ['text']],
	['chooses its radio button', `<input type="radio" value={last} checked={text === last} onChange={() => { text = last; }} />`, '', undefined],
	['chooses its radio button by a literal', `<input type="radio" checked={text === 'a'} onChange={() => { text = "a"; }} />`, '', undefined],
])('a field shows its state again after a handler that may store something else: one that %s', async (_, markup, setup, states) => {
	const { protocolView, symbolModules } = await compile(markup, setup);
	const follows = (protocolView.events as ReadonlyArray<{ fieldFollows?: { graphNodeIds: ReadonlyArray<string> } }>)
		.flatMap((event) => event.fieldFollows?.graphNodeIds ?? []);
	const modules = JSON.stringify(symbolModules);
	expect(modules.includes('field-follows')).toBe(states !== undefined);
	for (const state of states ?? []) expect(modules).toContain(`marklessFieldFollows(context, \\"value\\", [\\"state:${state}\\"])`);
	expect(follows).toEqual([]);
});

test.each([
	['a checkbox its handler keeps off', '<input type="checkbox" checked={on} onChange={() => { on = false; }} />', 'let on = state(false);', 'on'],
	['a checkbox its handler never unchecks', `<input type="checkbox" checked={text === 'a'} onChange={() => { text = 'a'; }} />`, '', 'text'],
	['a radio button whose handler chooses another', `<input type="radio" checked={text === 'b'} onChange={() => { text = 'a'; }} />`, '', 'text'],
])('%s shows its state again, though the handler never looks at it', async (_, markup, setup, shown) => {
	const { symbolModules } = await compile(markup, setup);
	expect(JSON.stringify(symbolModules)).toContain(`marklessFieldFollows(context, \\"checked\\", [\\"state:${shown}\\"])`);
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

// Only an input that may show a number carries the code that keeps `12.` while it is typed.
test.each([
	['a number field', `<input type="number" value={text} onInput={(event) => { text = event.currentTarget.value; }} />`, true],
	['a type known only on the page', `<input type={last} value={text} />`, true],
	['a spread that may bring a type', `<input {...form} value={text} />`, true],
	['a written type beside a spread', `<input {...form} type="text" value={text} />`, false],
	['a text field over a number', `<input value={count} />`, true],
	['a text field over a computed that adds a number', `<input value={added} />`, true],
	['a text field over text joined to text', `<input value={shown} />`, false],
	['a text field over a computed of a computed text', `<input value={louder} />`, false],
	['a text field over a template', '<input value={`${count} kg`} />', false],
	['a text field over text in capitals', `<input value={text.toUpperCase()} />`, false],
	['a text field over part of a text', `<input value={text.slice(0, 3)} />`, false],
	['a text field over part of something unknown', `<input value={form.rest.slice(0, 3)} />`, true],
	['a text field over a list as text', `<input value={form.rest.join(', ')} />`, false],
	['a text field over a number as text', `<input value={String(count)} />`, false],
	['a text field over text or a number', `<input value={last ? text : count} />`, true],
	['a text field over text or text', `<input value={text || 'none'} />`, false],
	['a text field a number is stored for', `<input value={text} onInput={(event) => { text = Number(event.currentTarget.value) as never; }} />`, true],
	['a text field over text', `<input value={text} onInput={(event) => { text = event.currentTarget.value; }} />`, false],
	['a text field over text in an object', `<input value={form.name} onInput={(event) => { form.name = event.currentTarget.value.trim(); }} />`, false],
	['a text field that alone fills a state from elsewhere', `<input value={given} onInput={(event) => { given = event.currentTarget.value; }} />`, false],
	['a text field over a state from elsewhere, stored without its spaces', `<input value={given} onInput={({ target }) => { const typed = target.value; given = typed.trim(); }} />`, false],
	['a text field over a state from elsewhere, stored as a number', `<input value={given} onInput={(event) => { given = Number(event.currentTarget.value); }} />`, true],
	['a text field over a state from elsewhere, set by a button too', `<><input value={given} onInput={(event) => { given = event.currentTarget.value; }} /><button onClick={() => { given = limit; }}>limit</button></>`, true],
	['a text field over a state from elsewhere that nothing stores to', `<input value={given} />`, true],
	['a text field over text in shared state', `<input value={box.text} onInput={(event) => box.type(event.currentTarget.value)} />`, false],
	['a text field over a number in shared state', `<input value={box.count} onInput={() => box.add()} />`, true],
	['a text field over text in shared state a number is stored for', `<input value={box.mixed} onInput={() => box.add()} />`, true],
	['a text field nobody can type in', `<input value={count} readonly />`, false],
	['a text field that is at times read-only', `<input value={count} readonly={last === 'x'} />`, true],
	['a password', `<input type="password" value={shown} />`, false],
	['a textarea', `<textarea value={shown} />`, false],
])('%s: the write of its value may be left out: %s', async (_shape, markup, held) => {
	const { symbolModules } = await compile(
		markup,
		"let count = state(0); let form = state({ name: '', rest: [] as string[] }); const shown = computed(() => text + last); const louder = computed(() => { if (last) return 'last'; return shown; }); const added = computed(() => count + 1); let given = state(limit); const box = useBox();",
		"import { limit } from './limits.ts'; const useBox = shared(() => { const kept = state({ text: '', count: 0, mixed: '' }); return { ...kept, type(next: string) { kept.text = next; }, add() { kept.count = kept.count + 1; kept.mixed = kept.count * 2 as never; } }; }, { scope: 'subtree' });",
	);
	const writes = symbolModules.modules.filter(({ source }) => source.includes('"setProp"'));
	expect(writes.map(({ source }) => source.includes('@markless/web/fns/number-field'))).toEqual([held]);
});

test('the type of an input stays in the build: no page is sent it', async () => {
	const { semanticGraph, publicRenderModule: { renderDataModuleSource } } = await compile('<input type="checkbox" checked={on} readonly />', 'let on = state(false);');
	expect(semanticGraph.hostNodes).toContainEqual(expect.objectContaining({ inputType: 'checkbox' }));
	expect(renderDataModuleSource).toContain('checkbox');
	expect(renderDataModuleSource).not.toContain('inputType');
	expect(renderDataModuleSource).not.toContain('inputReadonly');
});
