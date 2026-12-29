import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A component handed a state may keep a copy of it, so a callback that can store something else than its argument must tell it.
async function handsBack(use: string, setup = '') {
	const { symbolModules, symbolResolver } = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { computed, state } from '@markless/core';
function Part({ value, onChange }: { value: string; onChange: (next: string) => void }) @{
	<button onClick={() => onChange(value + '!')}>{value}</button>
}
export default function Page() @{
	let text = state('');
	let other = state('');
	const form = state({ name: '' });
	const big = computed(() => text.toUpperCase());
	${setup}
	<main>${use}<output>{text + other + form.name + big}</output></main>
}`,
	});
	const marked = symbolResolver.symbols.flatMap((symbol) => (symbol.kind === 'callback-prop' ? [symbol.handsBack] : []));
	expect(marked).toHaveLength(1);
	const loads = symbolModules.modules.some(({ source }) => source.includes('@markless/web/fns/hands-back'));
	expect(loads).toBe(marked[0] !== undefined);
	return marked[0];
}

test.each([
	['limits it', `<Part value={text} onChange={(next) => { text = next.slice(0, 5); }} />`, '', ['state:text']],
	['refuses it', `<Part value={text} onChange={() => { text = 'a'; }} />`, '', ['state:text']],
	['stores it at times as something else', `<Part value={text} onChange={(next) => { if (other) text = next; else text = ''; }} />`, '', ['state:text']],
	['limits a field of an object', `<Part value={form.name} onChange={(next) => { form.name = next.trim(); }} />`, '', ['state:form']],
	['limits what a computed shows', `<Part value={big} onChange={(next) => { text = next.toLowerCase(); }} />`, '', ['state:text']],
	['stores it as it is, and a computed shows it', `<Part value={big} onChange={(next) => { text = next; }} />`, '', ['state:text']],
	['shortens its own parameter first', `<Part value={text} onChange={(next) => { next = next.slice(0, 5); text = next; }} />`, '', ['state:text']],
	['limits it on the way to a function that stores it', `<Part value={text} onChange={(next) => { store(next.slice(0, 5)); }} />`, 'const store = (value: string) => { text = value; };', ['state:text']],
	['limits it in a function it calls by a second name', `<Part value={text} onChange={(next) => { const run = store; run(next); }} />`, 'const store = (value: string) => { text = value.slice(0, 5); };', ['state:text']],
	['limits it in a function given a second name outside', `<Part value={text} onChange={(next) => { run(next); }} />`, 'const store = (value: string) => { text = value.slice(0, 5); }; const run = store;', ['state:text']],
	['limits it in a function with a name of its own', `<Part value={text} onChange={(next) => { store(next); }} />`, 'const store = function limit(value: string) { text = value.slice(0, 5); };', ['state:text']],
	['is a function by name', `<Part value={text} onChange={limit} />`, 'const limit = (next: string) => { text = next.trim(); };', ['state:text']],
])('a callback that writes the handed state hands it back when it %s', async (_, use, setup, states) => {
	expect((await handsBack(use, setup))?.states).toEqual(states);
});

test.each([
	['stores its argument as it is', `<Part value={text} onChange={(next) => { text = next; }} />`],
	['stores it as it is at times', `<Part value={text} onChange={(next) => { if (other) text = next; }} />`],
	['writes another state', `<Part value={text} onChange={(next) => { other = next.trim(); }} />`],
	['waits first, so may answer older text,', `<Part value={text} onChange={async (next) => { await null; text = next.trim(); }} />`],
	['writes later, so may answer older text,', `<Part value={text} onChange={(next) => { setTimeout(() => { text = next.trim(); }, 300); }} />`],
	['has a function write later', `<Part value={text} onChange={(next) => { waiting = next; setTimeout(store, 300); }} />`, 'let waiting = ""; const store = () => { text = waiting.trim(); };'],
	['has a function write later by a second name', `<Part value={text} onChange={(next) => { waiting = next; const run = store; setTimeout(run, 300); }} />`, 'let waiting = ""; const store = () => { text = waiting.trim(); };'],
	['has an async function write', `<Part value={text} onChange={(next) => { void store(next); }} />`, 'const store = async (value: string) => { await null; text = value.trim(); };'],
	['is a function by name and stores its argument', `<Part value={text} onChange={store} />`, 'const store = (value: string) => { text = value; };'],
	['writes nothing', `<Part value={text} onChange={(next) => console.log(next)} />`],
	['is beside a fixed value', `<Part value="a" onChange={(next) => { text = next.trim(); }} />`],
])('a callback that %s loads nothing', async (_, use, setup = '') => {
	expect(await handsBack(use, setup)).toBeUndefined();
});

test('a computed handed on is named with the part of it the component is handed', async () => {
	const marked = await handsBack(`<Part value={clean.text} onChange={(next) => { text = next; }} />`, 'const clean = computed(() => ({ text: text.trim(), long: text.length > 5 }));');
	expect(marked?.computeds).toEqual([['computed:clean', 'text']]);
});
