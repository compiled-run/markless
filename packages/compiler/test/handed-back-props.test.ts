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

const SHARED_PART = `const partState = shared(() => {
	const part = state({ value: '', open: false });
	return { ...part, onChange: undefined as ((next: string) => void) | undefined, set(next: string) { part.value = next; part.onChange?.(next); } };
}, { scope: 'subtree' });
function Part({ value = '', open = false, onChange }: { value?: string; open?: boolean; onChange: (next: string) => void }) @{
	const part = partState();
	part.onChange = onChange;
	part.value = value;
	part.open = open;
	<input value={part.value} onInput={(event) => part.set(event.currentTarget.value)} />
}
function Row({ row, onText }: { row: { value: string }; onText: (next: string) => void }) @{ <Part value={row.value} onChange={onText} /> }
function Rest({ label, ...rest }: { label: string; value: string; onChange: (next: string) => void }) @{ <b><i>{label}</i><Part {...rest} /></b> }
function Whole(props: { value: string; open?: boolean; onChange: (next: string) => void }) @{
	const part = partState();
	part.onChange = props.onChange;
	part.value = props.value;
	part.open = props.open ?? false;
	<input value={part.value} onInput={(event) => part.set(event.currentTarget.value)} />
}
function Pair({ value, onChange }: { value: string; onChange: (next: string) => void }) @{ <b><Part onChange={() => {}} /><Part value={value} onChange={onChange} /></b> }
function Spread({ fields, onChange }: { fields: { value: string }; onChange: (next: string) => void }) @{ <b><Part {...fields} onChange={onChange} /></b> }
function Field({ value, onText }: { value: string; onText: (next: string) => void }) @{ <input value={value} onInput={(event) => onText(event.currentTarget.value)} /> }`;

// The mark of the row's own callback; what the components above hand on is not in the row.
async function rowHandsBack(row: string, list = 'rows') {
	const { symbolModules, symbolResolver } = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { computed, shared, state } from '@markless/core';
${SHARED_PART}
const cut = (rows: { id: string; value: string }[], to: { value: string }) => rows.map((row) => ({ ...row, value: to.value.slice(0, 3) }));
export default function Page() @{
	let rows = state([{ id: 'one', value: '' }]);
	let note = state('');
	const shown = computed(() => rows.filter((row) => row.id));
	<main>@for (const row of ${list}; key row.id) { <section>${row}</section> }<p>{note}</p></main>
}`,
	});
	const marked = symbolResolver.symbols.flatMap((symbol) => (symbol.kind === 'callback-prop' && symbol.source.startsWith('(next)') ? [symbol.handsBack] : []));
	expect(marked).toHaveLength(1);
	const loads = symbolModules.modules.some(({ source }) => source.includes('@markless/web/fns/row-hands-back'));
	expect(loads).toBe(marked[0]?.row !== undefined);
	return marked[0];
}
const setRow = (value: string) => `rows = rows.map((one) => (one.id === row.id ? { ...one, value: ${value} } : one));`;
const COPY = { instance: '', field: ['shared:src/Page.tsui#partState/state:part', 'value'] };
const below = (at: number) => ({ ...COPY, instance: `c${at}:` });

test.each([
	['limits it', `<Part value={row.value} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', [COPY]],
	['limits it in the item itself', `<Part value={row.value} onChange={(next) => { row.value = next.slice(0, 3); }} />`, 'value', [COPY]],
	['limits what is shown another way', `<Part value={row.value.trim()} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', [COPY]],
	['stores it through a function that may change it', `<Part value={row.value} onChange={(next) => { rows = cut(rows, { value: next }); }} />`, 'value', [COPY]],
	['limits it for a component further down', `<Row row={row} onText={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'row', [below(0)]],
	['limits it for a component that hands on the rest', `<Rest label="a" value={row.value} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', [below(1)]],
	['limits one of two values a component copies', `<Part value={row.value} open={row.id === 'a'} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', [COPY]],
	['limits one of two in the item itself', `<Part value={row.value} open={row.id === 'a'} onChange={(next) => { row.value = next.slice(0, 3); }} />`, 'value', [COPY]],
	['limits it for a component that reads its props through one name', `<Whole value={row.value} open={row.id === 'a'} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', [COPY]],
	['limits it for one of two parts', `<Pair value={row.value} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', [below(3)]],
	['limits it for a component that spreads a prop', `<Spread fields={row} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'fields', [below(4), { instance: 'c4:', field: [COPY.field[0], 'open'] }]],
	['stores it as it is, and the row shows it another way', `<Part value={row.value.trim()} onChange={(next) => { ${setRow('next')} }} />`, 'value', [COPY]],
	['stores it at times only', `<Part value={row.value} onChange={(next) => { rows = rows.map((one) => (one.id === row.id && !note ? { ...one, value: next } : one)); }} />`, 'value', [COPY]],
	['stores it for the whole list or not at all', `<Part value={row.value} onChange={(next) => { rows = note ? rows.map((one) => ({ ...one, value: next })) : rows; }} />`, 'value', [COPY]],
	['limits it for a component that keeps no copy', `<Field value={row.value} onText={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'value', []],
])('a callback in a list row that %s names the prop and the fields filled from it', async (_, row, prop, copies) => {
	expect((await rowHandsBack(row))?.row).toMatchObject({ itemName: 'row', props: [prop], copies });
});

test('a list over a computed is named, as it may come out the same', async () => {
	const marked = await rowHandsBack(`<Part value={row.value} onChange={(next) => { ${setRow('next.slice(0, 3)')} }} />`, 'shown');
	expect(marked).toMatchObject({ states: ['state:rows'], computeds: [['computed:shown']] });
	expect(await rowHandsBack(`<Part value={row.value} onChange={(next) => { ${setRow('next')} }} />`, 'shown')).toMatchObject({ computeds: [['computed:shown']] });
});

test.each([
	['stores its argument in the item it copies', `<Part value={row.value} onChange={(next) => { ${setRow('next')} }} />`],
	['stores its argument in the item', `<Part value={row.value} onChange={(next) => { row.value = next; }} />`],
	['stores its argument in every item', `<Part value={row.value} onChange={(next) => { rows = rows.map((one) => ({ ...one, value: next })); }} />`],
	['limits a field of the item that the component is not handed', `<Part value={row.id} onChange={(next) => { ${setRow('next.trim()')} }} />`],
	['stores it for a component further down', `<Row row={row} onText={(next) => { ${setRow('next')} }} />`],
	['writes something else', `<Part value={row.value} onChange={(next) => { note = next.trim(); }} />`],
])('a callback in a list row that %s loads nothing', async (_, row) => {
	expect(await rowHandsBack(row)).toBeUndefined();
});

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
