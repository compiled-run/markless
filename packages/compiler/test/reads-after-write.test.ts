import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/compile-module.ts';
import { readsAfterWriteOf } from '../src/passes/reads-after-write.ts';

async function derivesOf(body: string, kind: 'event-handler' | 'callback-prop' | 'behavior' = 'event-handler') {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { computed, state } from '@markless/core';

function Child({ total, onAdd }: { readonly total: number; readonly onAdd: () => void }) @{
	const label = computed(() => total + ' in all');
	<p>{label}</p>
}

export default function Page() @{
	let count = state(1);
	let other = state(1);
	const box = state({ w: 1, h: 1, list: [1] });
	const doubled = computed(() => count * 2);
	const next = computed(() => doubled + 1);
	const width = computed(() => box.w * 2);
	const size = computed(() => box.list.length);
	const bump = () => { count++; };

	<main>${body}</main>
}`,
		symbols: [],
	});
	const symbol = result.symbolResolver.symbols.find((candidate) => candidate.kind === kind)!;
	const module = result.symbolModules.modules.find((candidate) => candidate.symbolId === symbol.id)!;
	const named = readsAfterWriteOf(symbol);
	expect(module.symbolImports?.map((entry) => entry.symbolId) ?? []).toEqual(
		named.map((entry) => entry.deriveSymbolId),
	);
	expect(module.source.includes('marklessReadsAfterWrite')).toBe(named.length > 0);
	return named.map((entry) => entry.graphNodeId);
}

const press = (handler: string) => `<button onClick={${handler}}>press</button>`;

test.each([
	['a computed', '() => { count++; log(doubled); }', ['computed:doubled']],
	['a computed over a computed, inputs first', '() => { count++; log(next); }', ['computed:doubled', 'computed:next']],
	['a field of an object', '() => { box.w = 3; log(width); }', ['computed:width']],
	['the length a written entry moves', '() => { box.list[1] = 3; log(size); }', ['computed:size']],
	['a whole object written over a field', '() => { Object.assign(box, { w: 3 }); log(width); }', ['computed:width']],
	['a write in an argument of a function called in place', '() => { ((n) => log(doubled, n))(count++); }', ['computed:doubled']],
	['a write in an arm that may go on', '() => { for (;;) { if (other) { count++; if (other > 1) break; return; } } log(doubled); }', ['computed:doubled']],
	['a write in an arm that returns through finally', '() => { try { if (other) { count++; return; } } finally { log(doubled); } }', ['computed:doubled']],
	['a write in an arm that returns from an inner function', '() => { (() => { if (other) { count++; return; } })(); log(doubled); }', ['computed:doubled']],
	['a write in a called function', '() => { bump(); log(doubled); }', ['computed:doubled']],
	['a read a loop comes back to', '() => { for (const n of [1, 2]) { log(doubled, n); count++; } }', ['computed:doubled']],
	['a read a kept function makes', '() => { const later = () => log(doubled); count++; later(); }', ['computed:doubled']],
	['a write a kept function makes', '() => { const add = () => { count++; }; add(); log(doubled); }', ['computed:doubled']],
	['a write a function declared below makes', '() => { add(); log(doubled); function add() { count++; } }', ['computed:doubled']],
	['a read after a wait nobody waits for', '() => { (async () => { await 0; log(doubled); })(); count++; }', ['computed:doubled']],
	['a second read of the same value', '() => { log(doubled); count++; log(doubled); }', ['computed:doubled']],
])('a handler derives again after its write: %s', async (_, handler, expected) => {
	expect(await derivesOf(press(handler))).toEqual(expected);
});

test.each([
	['only reads', '() => log(doubled)'],
	['only writes', '() => { count++; }'],
	['reads before it writes', '() => { log(doubled); count++; }'],
	['reads before it calls a function that writes', '() => { if (doubled > 4) return; bump(); }'],
	['reads before a loop that writes', '() => { log(doubled); for (const n of [1, 2]) count += n; }'],
	['writes the computed back into its input', '() => { count = doubled + 1; }'],
	['writes another field of the same object', '() => { box.h = 3; log(width); }'],
	['writes in an arm that returns before the read', '() => { if (other) { count++; return; } log(doubled); }'],
	['passes the read to a function called in place that writes', '() => { ((n) => { count = n; })(doubled); }'],
	['writes something the computed does not read', '() => { other++; log(doubled); }'],
])('a handler that %s keeps the code it had', async (_, handler) => {
	expect(await derivesOf(press(handler))).toEqual([]);
});

test.each([
	['writes before the read', '() => { count++; log(doubled); }', ['computed:doubled']],
	['reads before it writes', '() => { log(doubled); count++; }', []],
])('an attach derives again as a handler does: %s', async (_, attach, expected) => {
	expect(await derivesOf(`<p attach={${attach}}>shown</p>`, 'behavior')).toEqual(expected);
});

test('a handler hands its write to the next one in the list', async () => {
	expect(await derivesOf(press('[() => { count++; }, () => log(doubled)]'))).toEqual(['computed:doubled']);
});

test('a callback derives the computed its own element also passes, and only that one', async () => {
	expect(
		await derivesOf('<Child total={doubled} onAdd={() => { count++; box.w = 2; }} />', 'callback-prop'),
	).toEqual(['computed:doubled']);
});

test('a derived input one use cannot route leaves the handler its callback in every use', async () => {
	const { boundSymbolResolver, symbolResolver } = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { computed, state } from '@markless/core';
const stamp = () => 'now';
function Pick({ tag, onPick }) @{
	let own = state(0);
	const next = computed(() => tag + own);
	<button onClick={() => { own++; onPick(next); }}>{next}</button>
}
export default function Page() @{
	let hits = state(0);
	const now = stamp();
	<main><Pick tag={now} onPick={() => { hits++; }} /><Pick tag={hits} onPick={() => { hits++; }} /></main>
}`,
		symbols: [],
	});
	const handler = symbolResolver.symbols.find((symbol) => symbol.kind === 'event-handler')!;
	const rows = boundSymbolResolver.rows.filter((row) => row.baseSymbolId === handler.id);
	expect(rows.map((row) => row.captureSlots.map((slot) => slot.route.kind))).toEqual([
		['graph-reference', 'callback-route'],
		['graph-reference', 'callback-route'],
	]);
});
