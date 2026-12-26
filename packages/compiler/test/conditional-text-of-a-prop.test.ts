import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

test('two arms holding text in the same element may follow a value read through a prop', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
function Many({ item }: { item: { count: number } }) @{
	<p>@if (item.count > 1) { <u>many</u> } @else { <u>one</u> }</p>
}
export default function Page() @{
	let item = state({ count: 1 });
	<main><button onClick={() => { item = { count: item.count + 1 }; }}>add</button><Many item={item} /></main>
}`,
	});
	expect(collectTsrxModuleDiagnostics(compiled).map(({ code }) => code)).toEqual([]);
});
