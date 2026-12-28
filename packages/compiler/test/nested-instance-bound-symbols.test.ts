import { protocolBoundSymbolBaseEnd } from '@markless/serializer';
import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { componentEdgeBoundSymbolEntries } from '../src/component-edge-instance.ts';

const twoLevels = `import { state } from '@markless/core';

function Pair({ name }: { readonly name: string }) @{
	<span><Choice to="dark" name={name} /><Choice to="light" name={name} /></span>
}

function Choice({ to, name }: { readonly to: string; readonly name: string }) @{
	const page = state({ last: '' });
	<button type="button" onClick={() => { page.last = to; }}>{name + ' ' + page.last}</button>
}

export default function Page() @{
	<main><Pair name="one" /><Pair name="two" /></main>
}`;

const threeLevels = `import { state } from '@markless/core';

function Toggle({ mode, owner }: { readonly mode: string; readonly owner: string }) @{
	let picked = state('');
	<li><button type="button" onClick={() => (picked = mode)}>{owner + picked}</button></li>
}

function Row({ group }: { readonly group: string }) @{
	<ul><Toggle mode="a" owner={group} /><Toggle mode="b" owner={group} /><Toggle mode="c" owner={group} /></ul>
}

function Panel({ side }: { readonly side: string }) @{
	<section><Row group={side} /></section>
}

export default function Deep() @{
	<div><Panel side="x" /><Panel side="y" /></div>
}`;

// Innermost edge first; each enclosing edge rebinds the id handed up by exact id, else by its base, as the runtime does.
async function composedRowsReachEveryBoundRow(source: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsui', source, symbols: [] });
	const tables = new Map<string, Map<string, string>>();
	for (const entry of componentEdgeBoundSymbolEntries(compiled.captureAnalysis, compiled.semanticGraph.componentEdges)) {
		const table = tables.get(entry.edgeId) ?? new Map<string, string>();
		table.set(entry.key, entry.rowId);
		tables.set(entry.edgeId, table);
	}
	const rows = compiled.captureAnalysis.boundResolverRows ?? [];
	expect(rows.some((row) => row.componentEdgePath.length > 1)).toBe(true);
	for (const row of rows) {
		let id = row.baseSymbolId;
		for (const edgeId of [...row.componentEdgePath].reverse()) {
			const table = tables.get(edgeId);
			const base = protocolBoundSymbolBaseEnd(id);
			id = table?.get(id) ?? (base > 0 ? table?.get(id.slice(0, base)) : undefined) ?? id;
		}
		expect(id).toBe(row.id);
	}
}

test('every instance of a component nested in another reaches its own bound row', async () => {
	await composedRowsReachEveryBoundRow(twoLevels);
});

test('every instance three components deep reaches its own bound row', async () => {
	await composedRowsReachEveryBoundRow(threeLevels);
});

test('outer instances with one inner instance each reach their own row through the base key', async () => {
	await composedRowsReachEveryBoundRow(twoLevels.replace('<Choice to="light" name={name} />', ''));
});

const box = `import { shared, state } from '@markless/core';
const boxState = shared(
	() => {
		const box = state({ checked: false });
		return {
			...box,
			onChange: undefined as ((next: boolean) => void) | undefined,
			toggle() {
				box.checked = !box.checked;
				box.onChange?.(box.checked);
			},
		};
	},
	{ scope: 'subtree' },
);
export function BoxRoot({ onChange, children }) @{
	const box = boxState();
	box.onChange = onChange;
	<div ui-checked={box.checked}>{children}</div>
}
export function BoxTrigger() @{
	const box = boxState();
	<button onClick={() => box.toggle()}>{box.checked}</button>
}`;

// Both files number their handler `symbol:0`, and only the exported component's own table binds the imported one.
const exportedRow = `import { state } from '@markless/core';
import { BoxRoot, BoxTrigger } from './box.tsui';
export function Item({ on, onSet }: { on: boolean; onSet: (on: boolean) => void }) @{
	<div><BoxRoot onChange={(next) => onSet(next)}><BoxTrigger /></BoxRoot>@if (on) { <Clear onClear={() => onSet(false)} /> }</div>
}
function Clear({ onClear }: { onClear: () => void }) @{
	<button type="button" onClick={() => onClear()}>clear</button>
}
export default function Page() @{
	let items = state([{ id: 'a', on: false }]);
	<main>@for (const item of items; key item.id) {
		<p><Item on={item.on} onSet={(on) => { items = items.map((one) => ({ ...one, on })); }} /></p>
	}</main>
}`;

test('an imported part in an exported row never reaches the handler of a component that shares its symbol id', async () => {
	const family = await compileTsrxModule({ filename: 'src/box.tsui', source: box, symbols: [] });
	const trigger = family.captureAnalysis.extractedSymbols.find(({ kind }) => kind === 'event-handler')!;
	const page = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: exportedRow,
		importedModuleInterfaces: { './box.tsui': family.moduleGraphInterface },
		symbols: [
			{
				id: `imported:box:${trigger.symbolId}`,
				chunk: 'virtual:box',
				exportName: 'run',
				componentEdgeId: 'component-edge:1',
				captureSymbol: trigger,
			},
		],
	});
	const rows = page.captureAnalysis.boundResolverRows ?? [];
	const part = rows.find((row) => row.loaderSymbolId && row.componentEdgePath.length === 1)!;
	const clear = rows.find((row) => !row.loaderSymbolId && row.componentEdgePath.length === 2)!;
	expect(part.id.slice(0, protocolBoundSymbolBaseEnd(part.id))).toBe(clear.id.slice(0, protocolBoundSymbolBaseEnd(clear.id)));
	const table = new Map(
		componentEdgeBoundSymbolEntries(page.captureAnalysis, page.semanticGraph.componentEdges)
			.filter((entry) => entry.edgeId === clear.componentEdgePath[0])
			.map((entry) => [entry.key, entry.rowId]),
	);
	const reached = (id: string) => table.get(id) ?? table.get(id.slice(0, protocolBoundSymbolBaseEnd(id)));
	expect(reached(part.id)).toBeUndefined();
	const inner = rows.find((row) => !row.loaderSymbolId && row.componentEdgePath.join() === clear.componentEdgePath[1])!;
	expect(reached(inner.id)).toBe(clear.id);
});
