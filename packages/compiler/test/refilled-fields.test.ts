import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A browser puts a menu's or tick box's choice back on a page it loads again. Only a handler that does nothing but change the page may run for that.

const PAGE = `let pick = state('a');
	let picks = state<string[]>([]);
	let rows = state([{ id: 1, on: false }]);
	let saved = storage('theme', 'light');
	let runs = state(0);
	let shadowed = state('');`;

const refills = async (markup: string, setup = '', component = '') =>
	(
		await compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `import { computed, element, state, storage } from '@markless/core';
import { go } from './go.ts';
let counted = 0;
let shadowed = '';
function store() { shadowed = 'b'; }
export function App({ onPick }: { onPick: (value: string) => void }) @{
	${PAGE}
	const field = element<HTMLSelectElement>();
	${setup}
	<main>${markup}</main>
}
${component}`,
			symbols: [],
		})
	).protocolView;

const refillOf = async (handler: string, setup?: string) => {
	const [event] = (await refills(`<select onChange={${handler}}><option value="a">a</option></select>`, setup)).events;
	return (event as { refill?: boolean }).refill;
};

test.each([
	['stores the choice', '(event) => { pick = event.currentTarget.value; }'],
	['stores it through event.target', '(event) => (pick = (event.target as HTMLSelectElement).value)'],
	['takes the event apart', '({ currentTarget: { value } }) => { pick = value; }'],
	['takes the field apart in its body', '(event) => { const { value } = event.currentTarget; pick = value.trim(); }'],
	['counts', '() => { runs++; }'],
	['works the value out', '(event) => { pick = String(Math.max(1, Number(event.currentTarget.value))); }'],
	['lists every choice', '(event) => { picks = [...event.currentTarget.selectedOptions].map((one) => one.value); }'],
	['lists them with Array.from', '(event) => { picks = Array.from(event.currentTarget.selectedOptions, (one) => one.value); }'],
	['adds to a list in place', '(event) => { picks.push(event.currentTarget.value); }'],
	['changes one row of a list', '(event) => { rows = rows.map((row) => (row.id === 1 ? { ...row, on: event.currentTarget.value === "a" } : row)); }'],
	['stops the event', '(event) => { event.stopPropagation(); pick = event.currentTarget.value; }'],
	['calls a function of the page', '(event) => choose(event.currentTarget.value)', 'const choose = (value: string) => { pick = value.toUpperCase(); };'],
	['hands the event to one', '(event) => choose(event)', 'const choose = (event) => { pick = event.currentTarget.value; };'],
	['returns early', '(event) => { const { value } = event.currentTarget; if (!value) return; for (const one of [value]) picks.push(one); }'],
	['reads one option', '(event) => { const { options, selectedIndex } = event.currentTarget; pick = options[selectedIndex].text; }'],
	['filters the options', '(event) => { picks = [...event.currentTarget.options].filter((one) => one.selected).map((one) => one.value); }'],
	['stores what a function works out', '(event) => { pick = clean(event.currentTarget.value); }', 'const clean = (value: string) => { if (value) return value.trim(); return "a"; };'],
	['falls back to a plain default', '(event) => choose(event.currentTarget.value)', 'const choose = (value: string, more = "!") => { pick = value + more; };'],
	['keeps a set', '(event) => { const seen = new Set(picks); seen.add(event.currentTarget.value); picks = [...seen]; }'],
	['is one', 'choose', 'function choose(event) { pick = event.currentTarget.value; }'],
])('a handler that %s may run again', async (_, handler, setup) => {
	expect(await refillOf(handler, setup)).toBe(true);
});

test.each([
	['opens an address', '(event) => { location.href = event.currentTarget.value; }'],
	['replaces the address', '(event) => { location.replace(event.currentTarget.value); }'],
	['reaches the address through window', '(event) => { window.location.assign(event.currentTarget.value); }'],
	['reaches it under another name', '(event) => { const where = location; where.replace(event.currentTarget.value); }'],
	['reaches it through a function', '(event) => { where().replace(event.currentTarget.value); }', 'const where = () => location;'],
	['hands it to a function', '(event) => send(location, event.currentTarget.value)', 'const send = (where, value) => { where.replace(value); };'],
	['gets the address from a callback', '(event) => { const all = [1].map(() => location); all[0].href = event.currentTarget.value; }'],
	['has the address as a default', '(event) => open(event.currentTarget.value)', 'const open = (value, where = location) => { where.href = value; };'],
	['holds the address in a map', '(event) => { const all = new Map([["a", location]]); all.get("a").href = event.currentTarget.value; }'],
	['holds the address in an object', '(event) => { const all = {}; all.where = location; all.where.href = event.currentTarget.value; }'],
	['reaches the address from an option', '(event) => { event.currentTarget.selectedOptions[0].ownerDocument.location.href = "/"; }'],
	['reaches it from an option in a callback', '(event) => { [...event.currentTarget.options].forEach((one) => { one.ownerDocument.location.href = "/"; }); }'],
	['writes the address in a loop head', '(event) => { for (location.href of [event.currentTarget.value]); }'],
	['gives a name the address in a loop head', '(event) => { let where = {}; for (where of [location]) where.href = "/"; }'],
	['has a getter that saves', '(event) => { const all = { get text() { saved = "a"; return "a"; } }; pick = all.text; }'],
	['writes the module name of a state', 'store'],
	['sends the form', '(event) => { pick = event.currentTarget.value; event.currentTarget.form.requestSubmit(); }'],
	['saves', '(event) => { fetch("/save?" + event.currentTarget.value); }'],
	['calls an import', '(event) => { go(event.currentTarget.value); }'],
	['hands an import on', '(event) => { [event.currentTarget.value].forEach(go); }'],
	['calls a prop', '(event) => { onPick(event.currentTarget.value); }'],
	['is a prop', 'onPick'],
	['is an import', 'go'],
	['waits', 'async (event) => { pick = event.currentTarget.value; }'],
	['does it in a function of the page', '(event) => choose(event.currentTarget.value)', 'const choose = (value: string) => { pick = value; go(value); };'],
	['does it later', '(event) => { pick = event.currentTarget.value; setTimeout(() => go(pick)); }'],
	['changes a saved value', '(event) => { saved = event.currentTarget.value; }'],
	['changes a value of the module', '() => { counted++; }'],
	['writes to the document', '(event) => { document.title = event.currentTarget.value; }'],
	['writes to the field', '(event) => { event.currentTarget.value = "a"; }'],
	['loads code', '(event) => { pick = event.currentTarget.value; import("./more.ts"); }'],
])('a handler that %s may not', async (_, handler, setup) => {
	expect(await refillOf(handler, setup)).toBeUndefined();
});

test('typed text is always handed to its handler, a pressed tick box never', async () => {
	const { events } = await refills(`
		<input onInput={(event) => go(event.currentTarget.value)} />
		<input type="date" onChange={(event) => go(event.currentTarget.value)} />
		<textarea onInput={(event) => go(event.currentTarget.value)} />
		<input type="checkbox" onChange={(event) => go(event.currentTarget.checked)} />
		<input type={pick} onChange={(event) => go(event.currentTarget.value)} />
		<input type="checkbox" onClick={() => { runs++; }} />
		<button onClick={() => { runs++; }}>go</button>`);
	expect(events.map((event) => (event as { refill?: boolean }).refill)).toEqual([true, true, true, undefined, undefined, false, undefined]);
});

test('a field in a list row, whose handler changes the row', async () => {
	const view = await refills(`@for (const row of rows; key row.id) { <p><input type="checkbox" checked={row.on} onChange={(event) => { row.on = event.currentTarget.checked; }} /><select onChange={() => go(row.id)}><option>a</option></select></p> }`);
	expect(view.keyedRepeats![0]!.rowEvents.map((event) => (event as { refill?: boolean }).refill)).toEqual([true, undefined]);
});

test('a row of a list inside another row', async () => {
	const view = await refills(`@for (const group of groups; key group.id) { <p>@for (const row of group.rows; key row.id) { <input type="checkbox" checked={row.on} onChange={(event) => { row.on = event.currentTarget.checked; }} /> }</p> }`, 'let groups = state([{ id: 1, rows: [{ id: 1, on: false }] }]);');
	expect(view.keyedRepeats!.flatMap(({ rowEvents }) => rowEvents.map((event) => (event as { refill?: boolean }).refill))).toEqual([true]);
});

test('rows whose handler does more say where they end, so that each can be marked', async () => {
	const ends = async (handler: string) =>
		(await refills(`<i>a</i>@for (const row of rows; key row.id) { <select onChange={${handler}}><option>a</option></select> }<b>b</b>`)).keyedRepeats![0]!.rowEndOffset;
	expect(await ends('() => go(row.id)')).toBe(1);
	expect(await ends('() => { runs++; }')).toBeUndefined();
});

test('a press handed on to an input, which may be a tick box, is never made again', async () => {
	const seen = async (tag: string) =>
		(await refills('<Box onClick={() => { runs++; }} />', '', `function Box({ ...rest }) @{ <${tag} {...rest} /> }`)).events.map((event) => (event as { refill?: boolean }).refill);
	expect(await seen('input')).toEqual([false]);
	expect(await seen('button')).toEqual([undefined]);
});

test('a handler handed on with a component\'s other props counts with the element\'s own', async () => {
	const box = (own: string) => `function Box({ ...rest }) @{ let own = state(0); <select ${own} {...rest}><option>a</option></select> }`;
	const seen = async (own: string, given: string) =>
		(await refills(`<Box onChange={${given}} />`, '', box(own))).events.every((event) => (event as { refill?: boolean }).refill);
	const page = '(event) => { pick = event.currentTarget.value; }';
	expect(await seen('', page)).toBe(true);
	expect(await seen('', '(event) => go(event)')).toBe(false);
	expect(await seen('onChange={() => { own++; }}', page)).toBe(true);
	expect(await seen('onChange={() => go(1)}', page)).toBe(false);
});
