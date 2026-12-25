import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

/** The texts the page writes into `<p>` when `count` is 4, each as the browser works it out. */
async function writtenTexts(text: string) {
	const compiled = await compileTsrxModule({
		filename: '/app/page.tsrx',
		symbols: [],
		source: `import { state } from '@markless/core';
export default function Page() @{
	let count = state(1);
	const half = 2;
	const now = () => count;
	const twice = (by: number) => count * by;
	<main><p>${text}</p><button onClick={() => { count++; }}>go</button></main>
}
`,
	});
	expect(collectTsrxModuleDiagnostics(compiled)).toEqual([]);
	const derives = new Map<string, unknown>([['state:count', 4]]);
	for (const { source, symbolId } of compiled.symbolModules.modules.filter(({ kind }) => kind === 'sync-computed-derive')) {
		const module = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}`)) as Record<string, unknown>;
		const run = Object.values(module).find((value) => typeof value === 'function') as (context: unknown) => unknown;
		const symbol = compiled.symbolResolver.symbols.find(({ id }) => id === symbolId) as { readonly graphNodeId: string };
		derives.set(symbol.graphNodeId, run({ graph: { read: (id: string) => derives.get(id) } }));
	}
	return (compiled.protocolView.domUpdates ?? []).map(({ graphNodeId, target }) => {
		const { prefix = '', suffix = '' } = target as { readonly prefix?: string; readonly suffix?: string };
		return `${prefix}${String(derives.get(graphNodeId))}${suffix}`;
	});
}

test.each([
	['a call beside a const', '{now()} of {half}', '4 of 2'],
	['two calls', '{now()} and {twice(3)}', '4 and 12'],
	['a call beside state', '{twice(2)}, then {count}', '8, then 4'],
	['a call that reads nothing beside state', '{String(half)} and {count}', '2 and 4'],
])('%s in one text is written as the whole text', async (_, text, whole) => {
	expect(await writtenTexts(text)).toEqual([whole]);
});
