import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// `drop` keeps a method local called `others`; the page reads its own computed `others`.
const store = (name: string) => `
import { shared, state } from '@markless/core';

export const ${name} = shared(() => {
	const box = state({ kept: {} as Record<string, number>, all: [1, 2] });
	return {
		...box,
		drop(id: string) {
			const { [id]: _gone, ...others } = box.kept;
			box.kept = others;
		},
	};
}, { scope: 'app' });
`;

const page = `
import { computed } from '@markless/core';
import { notes } from './notes.tsui';
import { repo } from './repo.tsui';

function List({ rows }: { readonly rows: readonly number[] }) @{
	<button onClick={() => console.log(rows.length)}>count</button>
}

export default function Page() @{
	const s = notes();
	const r = repo();
	const others = computed(() => s.all.filter((each) => each > 1));
	<div title={String(r.all.length)}>
		<List rows={others} />
	</div>
}
`;

test('a child handler reads the value the page passed when a store method has a local of the same name', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/notes.tsui', source: store('notes'), importSource: './notes.tsui' },
		{ filename: 'src/repo.tsui', source: store('repo'), importSource: './repo.tsui' },
		{ filename: 'src/page.tsui', source: page },
	]);
	const compiled = results.at(-1)!;

	expect(compiled.semanticGraph.diagnostics).toEqual([]);
	const routes = compiled.captureAnalysis.extractedSymbols
		.flatMap((symbol) => symbol.captureSlots)
		.filter((slot) => slot.propName === 'rows')
		.flatMap((slot) => slot.routes);
	expect(routes).toEqual([
		expect.objectContaining({ kind: 'graph-reference', graphNodeId: 'computed:others', path: ['length'] }),
	]);
});
