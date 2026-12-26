import { describe, expect, test } from 'vitest';
import { mentionsName, namesIn, rootNamesIn } from '../src/artifact-helpers/names.ts';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const child = (test: string) => `export function Child(${test}
export function App() @{ let on = state(true); <div><button onClick={() => { on = !on; }}>flip</button><Child NAME={on} /></div> }`;

const cases = {
	'a state in text': `export function App() @{ let NAME = state(0); <button onClick={() => { NAME++; }}>{NAME}</button> }`,
	'a field of a state': `export function App() @{ let box = state({ NAME: 0 }); <button onClick={() => { box.NAME++; }}>{box.NAME}</button> }`,
	'a state in an attribute': `export function App() @{ let NAME = state('a'); <button class={NAME} onClick={() => { NAME = 'b'; }}>go</button> }`,
	'a state in @if': `export function App() @{ let NAME = state(true); <div><button onClick={() => { NAME = !NAME; }}>flip</button>@if (NAME) { <b>yes</b> }</div> }`,
	'a computed value': `export function App() @{ let n = state(1); const NAME = computed(() => n * 2); <button onClick={() => { n++; }}>{NAME}</button> }`,
	'a destructured prop': child(`{ NAME }: { NAME: boolean }) @{ <p>@if (NAME) { <b>yes</b> } @else { <i>{NAME}</i> }</p> }`),
	'a prop read off props': child(`props: { NAME: boolean }) @{ <p>@if (props.NAME) { <b>yes</b> } @else { <i>{props.NAME}</i> }</p> }`),
	'a field of a row': `export function App() @{ let rows = state([{ id: 1, NAME: 'a' }]); <ul>@for (const row of rows; key row.id) { <li onClick={() => { row.NAME = 'b'; }}>{row.NAME}</li> }</ul> }`,
	'a destructured row': `export function App() @{ let rows = state([{ id: 1, NAME: 'a' }]); <ul>@for (const { id, NAME } of rows; key id) { <li>{NAME}</li> }</ul> }`,
	'an imported value': `import { NAME } from './values';\nexport function App() @{ let n = state(1); <button onClick={() => { n = NAME; }}>{n + NAME}</button> }`,
};

async function compile(template: string, name: string) {
	const source = `import { computed, state } from '@markless/core';\n${template.replaceAll('NAME', name)}`;
	const result = await compileTsrxModule({ filename: 'App.tsui', source, symbols: [] });
	expect(collectTsrxModuleDiagnostics(result)).toEqual([]);
	return JSON.stringify(result, (_, value) =>
		value instanceof Map || value instanceof Set ? [...value] : value,
	).replaceAll(name, 'NAME');
}

// Each name has a plain one of the same length beside it, so that source positions agree.
describe.each([
	['été', 'zqz'],
	['名前', 'zq'],
	['цена', 'zqzq'],
])('%s compiles as %s does', (name, plain) => {
	test.each(Object.entries(cases))('%s', async (_, template) => {
		expect(await compile(template, name)).toBe(await compile(template, plain));
	});
});

test('a name is found whole, in any script and with a $', () => {
	expect(namesIn('été.名前 + $a1')).toEqual(['été', '名前', '$a1']);
	expect(rootNamesIn('été.名前 + a . b')).toEqual(['été', 'a']);
	expect(mentionsName('été + 1', 't')).toBe(false);
	expect(mentionsName('row.été', 'été')).toBe(false);
	expect(mentionsName('(total$ + 1)', 'total$')).toBe(true);
});
