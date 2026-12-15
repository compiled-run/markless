import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An event record says when the compiler made its handler async to await a callback prop, so the runtime knows a promise it returns is not only the author's.

const source = `import { state } from '@markless/core';
import { save } from './save.ts';

function Picker({ onPick }: { onPick: (id: string) => void }) @{
	<div>
		<button data-calls onClick={() => onPick('a')}>a</button>
		<button data-returns onClick={() => save('b')}>b</button>
	</div>
}

export default function Page() @{
	let picked = state('');
	<main>
		<Picker onPick={(id) => (picked = id)} />
		<p>{picked}</p>
	</main>
}
`;

test('only the record whose handler awaits a callback prop carries awaitsCallback', async () => {
	const compiled = await compileTsrxModule({ filename: '/src/page.tsrx', source, symbols: [] });
	const baseOf = new Map(
		(compiled.captureAnalysis.boundResolverRows ?? []).map((row) => [row.id, row.baseSymbolId]),
	);
	const handlerSource = (symbolId: string) =>
		compiled.symbolModules.modules.find(
			(module) => module.symbolId === (baseOf.get(symbolId) ?? symbolId),
		)?.source ?? '';
	const clicks = compiled.protocolView.events
		.filter((event) => event.eventName === 'click')
		.map((event) => ({
			awaitsCallback: event.awaitsCallback === true,
			async: event.symbolIds.some((symbolId) =>
				handlerSource(symbolId).includes('async function'),
			),
		}));
	expect(clicks).toHaveLength(2);
	expect(clicks).toContainEqual({ awaitsCallback: true, async: true });
	expect(clicks).toContainEqual({ awaitsCallback: false, async: false });
});
