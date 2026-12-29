import { expect, test } from 'vitest';
import { compileTsrxModule, emitSymbolResolverModule } from '../src/index.ts';

// Host ids and a bound row's instance path number a component by the same module edge; only a part passed as children has a longer instance path.
const source = (inner: string) => `import { element, state } from '@markless/core';

function Note({ children }) @{
	<em>{children}</em>
}

function Card({ title }: { readonly title: string }) @{
	let seen = state(0);
	${inner}

	<section>
		<Note>n</Note>
		<button type="button" onClick={() => {
			seen++;
			${inner ? 'mark.dataset.title = title;' : 'console.info(title);'}
		}}>{title}</button>
		<span ${inner ? 'el={mark}' : ''}>{seen}</span>
	</section>
}

export default function Deck() @{
	<main>
		<Card title="one" />
		<Card title="two" />
	</main>
}
`;

async function compile(inner: string) {
	return compileTsrxModule({ filename: 'src/deck.tsui', source: source(inner), symbols: [] });
}

test('a bound row of a component that binds a handle carries its host path', async () => {
	const result = await compile('const mark = element<HTMLSpanElement>();');
	const rows = result.boundSymbolResolver.rows.filter((row) => row.instancePath);
	expect(rows.map((row) => [row.instancePath, row.hostPath])).toEqual([
		['c1:', 'c1:'],
		['c2:', 'c2:'],
	]);
});

test('a component that binds no handle adds no host path', async () => {
	const result = await compile('');
	expect(result.boundSymbolResolver.rows.some((row) => row.hostPath !== undefined)).toBe(false);
});

test('a handler that reads a handle says so for a composer in another module, and only that one', async () => {
	const symbols = async (inner: string) => (await compile(inner)).captureAnalysis.extractedSymbols.filter((symbol) => symbol.kind === 'event-handler');
	expect((await symbols('const mark = element<HTMLSpanElement>();')).map((symbol) => symbol.readsElementHandle)).toEqual(['own']);
	expect((await symbols('')).map((symbol) => symbol.readsElementHandle)).toEqual([undefined]);
});

test("a handler that reads only a widget's handle is told apart: the widget's own path names it", async () => {
	const result = await compileTsrxModule({
		filename: 'src/widget.tsui',
		symbols: [],
		source: `import { element, shared } from '@markless/core';
const box = shared(() => {
	const mark = element<HTMLSpanElement>();
	return { mark };
});
export function Mark() @{
	const own = box();
	<button type="button" onClick={() => { own.mark.dataset.seen = 'yes'; }}><span el={own.mark}>x</span></button>
}`,
	});
	expect(result.captureAnalysis.extractedSymbols.filter((symbol) => symbol.kind === 'event-handler').map((symbol) => symbol.readsElementHandle)).toEqual(['shared']);
});

async function handleScopeOf(row: { readonly id: string; readonly baseSymbolId: string }) {
	const source = emitSymbolResolverModule({
		symbols: [
			{
				id: row.baseSymbolId,
				chunk: `data:text/javascript,${encodeURIComponent(
					"export const run = (context) => context.getElementHandle('element:mark')",
				)}`,
				exportName: 'run',
			},
		],
		boundSymbols: [row] as never,
	});
	const resolver = (await import(`data:text/javascript,${encodeURIComponent(source)}`)) as {
		loadSymbol(id: string): Promise<(context: object) => unknown>;
	};
	const handler = await resolver.loadSymbol(row.id);
	return handler({
		graph: { read: () => undefined },
		getElementHandle: (id: string, scope?: string) => [id, scope],
	});
}

test('the resolver reads a bound instance handle under that instance host path', async () => {
	const result = await compile('const mark = element<HTMLSpanElement>();');
	const second = result.boundSymbolResolver.rows.find((row) => row.instancePath === 'c2:')!;
	expect(await handleScopeOf(second)).toEqual(['element:mark', 'c2:']);
});

test('a resolver with no host path emits no handle reader of its own', async () => {
	const result = await compile('');
	const row = result.boundSymbolResolver.rows.find((candidate) => candidate.instancePath)!;
	const source = emitSymbolResolverModule({
		symbols: [{ id: row.baseSymbolId, chunk: 'data:text/javascript,export const run = () => 0', exportName: 'run' }],
		boundSymbols: [row] as never,
	});
	expect(source).not.toContain('hostPath');
});
