import { expect, test } from 'vitest';
import type { RuntimeGraph } from '@markless/runtime';
import { marklessInstanceScopedLoadSymbol } from '../src/fns/instance-scope.ts';
import { marklessForwardedSymbol, marklessReboundSymbol } from '../src/fns/rebound-symbol.ts';
import { MARKLESS_SYMBOL_UNKNOWN } from '../src/fns/symbol-unknown.ts';
import type { ResumeSymbol, ResumeSymbolContext } from '../src/resume-types.ts';

// The page places List at `c0:`; List places Panel in its keyed rows at `c0:` and hands it
// the `onSave` the page passed. Panel's handler is asked for as `c0:r:<key>:c0:symbol:0`.
const childRow = 'bound:symbol%3A0:0[b=;k=repeat%3A0]';
const pageRow = `bound:(${childRow}):0`;

function loaders(forwarded: string | Readonly<Record<string, string>>, held = [pageRow]) {
	const ran: string[] = [];
	const rowSymbol =
		(name: string): ResumeSymbol =>
		(context) => {
			ran.push(`${name} ${(context.graph as unknown as { readonly name: string }).name}`);
		};
	const childTable = (symbolId: string) =>
		symbolId.startsWith('c0:')
			? marklessReboundSymbol(
					rowSymbol('list row'),
					'c0:',
					() => rowSymbol('panel'),
					childRow,
				)
			: rowSymbol(`list ${symbolId}`);
	const pageTable = (symbolId: string) => {
		const asked = symbolId.slice('c0:'.length);
		return marklessForwardedSymbol(
			childTable(asked),
			forwarded,
			'c0:',
			(id) =>
				held.includes(id)
					? rowSymbol('page row')
					: Promise.reject(Object.assign(new Error(id), { code: MARKLESS_SYMBOL_UNKNOWN })),
			asked,
		);
	};
	return { load: marklessInstanceScopedLoadSymbol(pageTable), ran };
}

async function click(
	load: (symbolId: string) => ResumeSymbol | Promise<ResumeSymbol>,
	symbolId: string,
) {
	const symbol = await load(symbolId);
	await symbol({
		graph: { name: 'page graph', read: () => undefined } as unknown as RuntimeGraph,
	} as unknown as ResumeSymbolContext);
}

test("a row the child answers for a forwarded callback runs as the composer's row, above the child's rows", async () => {
	const { load, ran } = loaders({ [childRow]: pageRow });
	await click(load, 'c0:r:right:c0:symbol:0');
	expect(ran).toEqual(['page row page graph']);
});

test('a row the composer does not forward stays with the child', async () => {
	const { load, ran } = loaders({ 'bound:symbol%3A9:0': pageRow });
	await click(load, 'c0:r:right:c0:symbol:0');
	expect(ran).toEqual(['list row page graph']);
});

test("an edge's suffix names the composer's row for the child's id", async () => {
	const { load, ran } = loaders('0');
	await click(load, 'c0:r:left:c0:symbol:0');
	expect(ran).toEqual(['page row page graph']);
});

test('a child row the composer did not republish under the suffix stays with the child', async () => {
	const { load, ran } = loaders('0', []);
	await click(load, 'c0:r:left:c0:symbol:0');
	expect(ran).toEqual(['list row page graph']);
});

test("a row bound further in keeps its own symbol when the child has a row of the same id", async () => {
	const { load, ran } = loaders('0');
	await click(load, 'c0:c0:c0:symbol:0');
	expect(ran).toEqual(['list row page graph']);
});

test("a child's row asked for by its own id, as an arm the browser rendered spells it, runs as the composer's row", async () => {
	const ran: string[] = [];
	const named = (name: string): ResumeSymbol => () => void ran.push(name);
	const pageTable = (symbolId: string) => {
		const asked = symbolId.slice('c0:'.length);
		return marklessForwardedSymbol(named('list row'), '0', 'c0:', () => named('page row'), asked);
	};
	await click(marklessInstanceScopedLoadSymbol(pageTable), `c0:${childRow}`);
	await click(marklessInstanceScopedLoadSymbol(pageTable), 'c0:symbol:4');
	expect(ran).toEqual(['page row', 'list row']);
});

test("a composer's row for a child placed in the composer's own keyed row reads the composer's values, not the row's", async () => {
	const read: string[] = [];
	const pageTable = (symbolId: string) =>
		marklessForwardedSymbol(
			() => undefined,
			'0',
			'c0:',
			() => (context) => void context.graph!.read('state:value'),
			symbolId.slice('c0:'.length),
		);
	for (const owner of ['', 'c2:']) {
		const load = marklessInstanceScopedLoadSymbol((id) => pageTable(id.slice(owner.length)));
		const symbol = await load(`${owner}r:1:c0:${childRow}`);
		await symbol({
			graph: { read: (id: string) => void read.push(id) },
		} as unknown as ResumeSymbolContext);
	}
	expect(read).toEqual(['state:value', 'c2:state:value']);
});
