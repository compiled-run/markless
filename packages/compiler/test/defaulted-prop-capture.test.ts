import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A destructured prop with a default is read through a computed; that computed's prop read must follow the edge like any other.
const source = (signature: string, read: string) => `import { state } from '@markless/core';

function Badge(${signature}) @{
	<p>{${read}}</p>
}

function Row({ name, picked = '' }: { readonly name: string; readonly picked?: string }) @{
	<li>{picked === name ? 'picked' : 'plain'}</li>
}

export default function Board() @{
	let chosen = state('');
	const names = ['x', 'y'];

	<main>
		<button type="button" onClick={() => (chosen = 'x')}>Pick</button>
		<Badge note={chosen} />
		<ul>
			@for (const name of names; key name) {
				<Row name={name} picked={chosen} />
			}
		</ul>
	</main>
}
`;

async function derives(signature: string, read: string) {
	const result = await compileTsrxModule({
		filename: 'src/board.tsrx',
		source: source(signature, read),
		symbols: [],
	});
	const modules = new Map(result.symbolModules.modules.map((module) => [module.symbolId, module]));
	return result.captureAnalysis.extractedSymbols
		.filter((symbol) => symbol.kind === 'sync-computed-derive' && symbol.captureSlots.length > 0)
		.map((symbol) => ({
			slots: symbol.captureSlots.map((slot) => ({ id: slot.id, routes: slot.routes })),
			module: modules.get(symbol.symbolId)?.source ?? '',
		}));
}

for (const [shape, signature, read] of [
	['a string default', "{ note = 'none' }: { readonly note?: string }", 'note'],
	['a renamed local', "{ note: label = 'none' }: { readonly note?: string }", 'label'],
] as const)
	test(`the computed applying ${shape} reads the prop through the edge that passed it`, async () => {
		const found = await derives(signature, read);
		const badge = found.find((entry) => entry.slots.some((slot) => slot.id.includes(':Badge:')));
		expect(badge?.slots).toEqual([
			{
				id: 'capture-slot:prop:Badge:note#0',
				routes: [expect.objectContaining({ kind: 'graph-reference', graphNodeId: 'state:chosen' })],
			},
		]);
		expect(badge?.module).toContain('context.capture.read("capture-slot:prop:Badge:note#0")');
		expect(badge?.module).not.toContain('context.graph.read("prop:props"');
	});

test('the computed applying a default in a list row component reads the prop through its edge', async () => {
	const found = await derives("{ note = 'none' }: { readonly note?: string }", 'note');
	const row = found.find((entry) => entry.slots.some((slot) => slot.id === 'capture-slot:prop:Row:picked#0'));
	expect(row?.slots[0]?.routes).toEqual([
		expect.objectContaining({ kind: 'graph-reference', graphNodeId: 'state:chosen' }),
	]);
});
